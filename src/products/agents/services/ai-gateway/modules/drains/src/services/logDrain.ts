import {
  badRequestError,
  notFoundError,
  preconditionFailedError,
  ServiceError
} from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import {
  db,
  getId,
  type Instance,
  type LogDrain,
  type Organization,
  Prisma,
  withTransaction
} from '@mtsrc/ai-gateway-db';
import {
  maxLogDrainsPerInstance,
  type LogDrainProvider,
  type LogDrainSecret,
  type LogDrainStatus
} from '@mtsrc/ai-gateway-spec';
import {
  drainSecretHint,
  generateSigningSecret,
  parseDrainConfig,
  parseDrainFilter,
  parseDrainSecret,
  storedDrainConfig
} from '../lib/config';
import {
  createDrainSecret,
  disableDrainSecret,
  readDrainSecret,
  updateDrainSecret
} from '../lib/nebula';
import {
  pausesByError,
  reportedStatusTransition,
  userStatusTransition,
  type ReportedDrainStatus,
  type UserDrainStatus
} from '../lib/status';
import { gatewayEventService } from './gatewayEvent';

export let logDrainInclude = {
  organization: true,
  instance: { include: { project: true } }
} as const;

export type LogDrainWithRelations = Prisma.LogDrainGetPayload<{
  include: typeof logDrainInclude;
}>;

export type LogDrainScope = { organization: Organization; instance: Instance };

let scopeWhere = (scope: LogDrainScope): Prisma.LogDrainWhereInput => ({
  organizationOid: scope.organization.oid,
  instanceOid: scope.instance.oid,
  deletedAt: null
});

class LogDrainServiceImpl {
  async createLogDrain(d: {
    scope: LogDrainScope;
    input: {
      name: string;
      provider: LogDrainProvider;
      config: unknown;
      secret?: unknown;
      filter?: unknown;
      includeContent?: boolean;
    };
  }) {
    let config = parseDrainConfig(d.input.provider, d.input.config);
    let filter = parseDrainFilter(d.input.filter);

    let signingSecret =
      d.input.provider == 'webhook' && d.input.secret === undefined
        ? generateSigningSecret()
        : null;
    let secret: LogDrainSecret = signingSecret
      ? { signingSecret }
      : this.requireSecret(d.input.provider, d.input.secret);

    let count = await db.logDrain.count({ where: scopeWhere(d.scope) });
    if (count >= maxLogDrainsPerInstance) {
      throw new ServiceError(
        preconditionFailedError({
          code: 'log_drain_limit_reached',
          message: `An instance can have at most ${maxLogDrainsPerInstance} log drains. Delete one before adding another.`
        })
      );
    }

    let ids = getId('logDrain');

    let nebulaSecretId = await createDrainSecret({
      organization: d.scope.organization,
      drainId: ids.id,
      secret
    });

    let logDrain = await db.logDrain.create({
      data: {
        ...ids,

        name: d.input.name,
        provider: d.input.provider,
        config: storedDrainConfig({ provider: d.input.provider, config, secret }),

        nebulaSecretId,
        secretHint: drainSecretHint(secret),

        filter,
        includeContent: d.input.includeContent ?? false,

        organizationOid: d.scope.organization.oid,
        instanceOid: d.scope.instance.oid
      },
      include: logDrainInclude
    });

    return { logDrain, signingSecret };
  }

  async getLogDrainById(d: { scope: LogDrainScope; logDrainId: string }) {
    let logDrain = await db.logDrain.findFirst({
      where: { ...scopeWhere(d.scope), id: d.logDrainId },
      include: logDrainInclude
    });
    if (!logDrain) throw new ServiceError(notFoundError('log_drain', d.logDrainId));

    return logDrain;
  }

  async listLogDrains(d: {
    scope: LogDrainScope;
    ids?: string[];
    providers?: LogDrainProvider[];
    statuses?: LogDrainStatus[];
  }) {
    let where: Prisma.LogDrainWhereInput = {
      ...scopeWhere(d.scope),
      id: d.ids?.length ? { in: d.ids } : undefined,
      provider: d.providers ? { in: d.providers } : undefined,
      status: d.statuses ? { in: d.statuses } : undefined
    };

    return Paginator.create(({ prisma }) =>
      prisma(
        async opts => await db.logDrain.findMany({ ...opts, where, include: logDrainInclude })
      )
    );
  }

  async updateLogDrain(d: {
    logDrain: LogDrainWithRelations;
    input: {
      name?: string;
      config?: unknown;
      secret?: unknown;
      filter?: unknown;
      includeContent?: boolean;
      status?: UserDrainStatus;
    };
  }) {
    this.assertNotDeleted(d.logDrain);

    let provider = d.logDrain.provider;
    let config =
      d.input.config === undefined ? undefined : parseDrainConfig(provider, d.input.config);
    let filter = d.input.filter === undefined ? undefined : parseDrainFilter(d.input.filter);
    let secret =
      d.input.secret === undefined ? null : parseDrainSecret(provider, d.input.secret);

    if (secret) {
      await updateDrainSecret({
        organization: d.logDrain.organization,
        drainId: d.logDrain.id,
        nebulaSecretId: d.logDrain.nebulaSecretId,
        secret
      });
    }

    let storedConfig =
      config || secret
        ? storedDrainConfig({
            provider,
            config: config ?? (d.logDrain.config as Record<string, unknown>),
            secret,
            previous: d.logDrain.config
          })
        : undefined;

    let status = d.input.status ? userStatusTransition(d.input.status) : undefined;

    return await db.logDrain.update({
      where: { oid: d.logDrain.oid },
      data: {
        name: d.input.name,
        config: storedConfig,
        secretHint: secret ? drainSecretHint(secret) : undefined,
        filter,
        includeContent: d.input.includeContent,

        status,
        statusMessage: status ? null : undefined,

        changedAt: new Date()
      },
      include: logDrainInclude
    });
  }

  async rotateLogDrainSecret(d: { logDrain: LogDrainWithRelations }) {
    this.assertNotDeleted(d.logDrain);
    if (d.logDrain.provider != 'webhook') {
      throw new ServiceError(
        badRequestError({
          message: 'Only webhook drains have a signing secret that can be rotated.'
        })
      );
    }

    let signingSecret = generateSigningSecret();

    await updateDrainSecret({
      organization: d.logDrain.organization,
      drainId: d.logDrain.id,
      nebulaSecretId: d.logDrain.nebulaSecretId,
      secret: { signingSecret }
    });

    let logDrain = await db.logDrain.update({
      where: { oid: d.logDrain.oid },
      data: { secretHint: drainSecretHint({ signingSecret }), changedAt: new Date() },
      include: logDrainInclude
    });

    return { logDrain, signingSecret };
  }

  async deleteLogDrain(d: { logDrain: LogDrainWithRelations }) {
    if (d.logDrain.deletedAt) return d.logDrain;

    let now = new Date();
    let logDrain = await db.logDrain.update({
      where: { oid: d.logDrain.oid },
      data: { deletedAt: now, changedAt: now },
      include: logDrainInclude
    });

    await disableDrainSecret({
      organization: logDrain.organization,
      nebulaSecretId: logDrain.nebulaSecretId
    }).catch(error =>
      console.warn('[ai-gateway] Could not disable Nebula secret', logDrain.id, error)
    );

    return logDrain;
  }

  async listActiveLogDrains(d: { after?: string; limit: number }) {
    let logDrains = await db.logDrain.findMany({
      where: { status: 'active', deletedAt: null, id: d.after ? { gt: d.after } : undefined },
      orderBy: { id: 'asc' },
      take: d.limit + 1,
      include: logDrainInclude
    });

    return this.page(logDrains, d.limit, logDrain => logDrain.id);
  }

  // Includes deleted drains, so the drain service can stop delivering to them.
  async listLogDrainChanges(d: { updatedAfter: Date; after?: string; limit: number }) {
    let cursor = d.after ? parseChangeCursor(d.after) : null;

    let logDrains = await db.logDrain.findMany({
      where: cursor
        ? {
            OR: [
              { changedAt: { gt: cursor.changedAt } },
              { changedAt: cursor.changedAt, oid: { gt: cursor.oid } }
            ]
          }
        : { changedAt: { gt: d.updatedAfter } },
      orderBy: [{ changedAt: 'asc' }, { oid: 'asc' }],
      take: d.limit + 1,
      include: logDrainInclude
    });

    return this.page(logDrains, d.limit, changeCursor);
  }

  async getLogDrainSecret(d: { logDrainId: string }) {
    let logDrain = await this.getServiceLogDrain(d.logDrainId);

    return await readDrainSecret({
      organization: logDrain.organization,
      drainId: logDrain.id,
      nebulaSecretId: logDrain.nebulaSecretId,
      note: 'ai-gateway log drain delivery'
    });
  }

  async reportLogDrainStatus(d: {
    logDrainId: string;
    status?: ReportedDrainStatus;
    statusMessage?: string | null;
    lastDeliveredAt?: Date;
    lagSeconds?: number | null;
  }) {
    let current = await this.getServiceLogDrain(d.logDrainId);

    let status = d.status
      ? reportedStatusTransition({ current: current.status, reported: d.status })
      : current.status;
    if (!status) {
      throw new ServiceError(
        preconditionFailedError({
          code: 'log_drain_paused_by_user',
          message: 'The drain was paused by the user, so its status cannot be changed.'
        })
      );
    }

    return await withTransaction(async db => {
      let logDrain = await db.logDrain.update({
        where: { oid: current.oid },
        data: {
          status,
          statusMessage: d.statusMessage,
          lastDeliveredAt: d.lastDeliveredAt,
          lagSeconds: d.lagSeconds,
          changedAt: status == current.status ? undefined : new Date()
        },
        include: logDrainInclude
      });

      if (pausesByError({ current: current.status, next: status })) {
        await gatewayEventService.recordEvent({
          instance: logDrain.instance,
          type: 'ai_gateway.log_drain.paused',
          payload: { logDrainId: logDrain.id, statusMessage: logDrain.statusMessage }
        });
      }

      return logDrain;
    });
  }

  private requireSecret(provider: LogDrainProvider, secret: unknown) {
    if (secret === undefined) {
      throw new ServiceError(
        badRequestError({ message: `A ${provider} drain needs a secret.` })
      );
    }

    return parseDrainSecret(provider, secret);
  }

  private async getServiceLogDrain(logDrainId: string) {
    let logDrain = await db.logDrain.findFirst({
      where: { id: logDrainId, deletedAt: null },
      include: logDrainInclude
    });
    if (!logDrain) throw new ServiceError(notFoundError('log_drain', logDrainId));

    return logDrain;
  }

  private assertNotDeleted(logDrain: LogDrain) {
    if (logDrain.deletedAt) {
      throw new ServiceError(
        preconditionFailedError({ message: 'A deleted log drain cannot be changed.' })
      );
    }
  }

  private page<T>(items: T[], limit: number, cursorOf: (item: T) => string) {
    let hasMore = items.length > limit;
    let page = hasMore ? items.slice(0, limit) : items;

    return {
      items: page,
      hasMore,
      nextCursor: hasMore ? cursorOf(page[page.length - 1]!) : null
    };
  }
}

let changeCursor = (logDrain: LogDrain) =>
  `${logDrain.changedAt.getTime()}:${logDrain.oid.toString()}`;

let parseChangeCursor = (cursor: string) => {
  let [time, oid] = cursor.split(':');
  if (!time || !oid || !/^\d+$/.test(time) || !/^\d+$/.test(oid)) {
    throw new ServiceError(badRequestError({ message: 'Invalid cursor.' }));
  }

  return { changedAt: new Date(Number(time)), oid: BigInt(oid) };
};

export let logDrainService = Service.create(
  'logDrainService',
  () => new LogDrainServiceImpl()
).build();
