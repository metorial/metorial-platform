import { conflictError, notFoundError, ServiceError, badRequestError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import {
  db,
  getId,
  withTransaction,
  type Instance,
  type Limit,
  type Prisma
} from '@mtsrc/ai-gateway-db';
import { Events } from '@mtsrc/ai-gateway-events';
import {
  limitIntervalToDb,
  maxLimitsPerOwner,
  type GatewayLimitInput,
  type GatewayLimitMetric,
  type GatewayLimitMode,
  type GatewayLimitScope
} from '@mtsrc/ai-gateway-spec';
import { limitOwnerColumns, limitOwnerKey, type LimitOwnerRef } from '../lib/limitOwner';
import { consumerCacheTag, getCachedGatewayToken, instanceCacheTag } from '../lib/tokenCache';
import { consumerService } from './consumer';

export let limitInclude = {
  token: true,
  consumer: true,
  _count: { select: { alerts: true } }
} as const;

export type LimitOwnerInput =
  | { scope: 'instance' }
  | { scope: 'token'; tokenId: string }
  | { scope: 'consumer'; consumerRef: string };

let isUniqueViolation = (error: unknown) =>
  (error as { code?: string } | null)?.code == 'P2002';

let badRequest = (message: string) => new ServiceError(badRequestError({ message }));

let uniqueLimitConflict = (message: string) => new ServiceError(conflictError({ message }));

class LimitServiceImpl {
  async createLimit(d: {
    instance: Instance;
    owner: LimitOwnerInput;
    input: GatewayLimitInput;
    createdByRef?: string;
  }) {
    let owner = await this.resolveOwner({ instance: d.instance, owner: d.owner });

    let limit = await this.createLimitRows({
      owner,
      inputs: [d.input],
      createdByRef: d.createdByRef
    });

    await this.clearLimitCache({ instance: d.instance, limit: limit[0]! });

    return await this.getLimitById({ instance: d.instance, limitId: limit[0]!.id });
  }

  // Joins the caller's transaction, so a token and its limits commit together.
  async createLimitRows(d: {
    owner: LimitOwnerRef;
    inputs: GatewayLimitInput[];
    createdByRef?: string;
  }) {
    if (d.inputs.length > maxLimitsPerOwner) {
      throw badRequest(`An owner can have at most ${maxLimitsPerOwner} limits.`);
    }

    try {
      return await withTransaction(async db => {
        let existing = await db.limit.count({ where: { ownerKey: limitOwnerKey(d.owner) } });
        if (existing + d.inputs.length > maxLimitsPerOwner) {
          throw badRequest(`An owner can have at most ${maxLimitsPerOwner} limits.`);
        }

        let created: Limit[] = [];

        for (let input of d.inputs) {
          created.push(
            await db.limit.create({
              data: {
                ...getId('limit'),
                ...limitOwnerColumns(d.owner),

                name: input.name ?? null,
                metric: input.metric,
                interval: limitIntervalToDb[input.interval],
                mode: input.mode ?? 'enforce',
                amount: input.amount,

                createdByRef: d.createdByRef
              }
            })
          );
        }

        return created;
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;

      throw uniqueLimitConflict(
        'A limit with the same metric, interval and mode already exists for this owner.'
      );
    }
  }

  async getLimitById(d: { instance: Pick<Instance, 'oid'>; limitId: string }) {
    let limit = await db.limit.findFirst({
      where: { id: d.limitId, instanceOid: d.instance.oid },
      include: limitInclude
    });
    if (!limit) throw new ServiceError(notFoundError('limit', d.limitId));

    return limit;
  }

  async listLimits(d: {
    instance: Pick<Instance, 'oid'>;
    scopes?: GatewayLimitScope[];
    tokenIds?: string[];
    consumerRefs?: string[];
    metrics?: GatewayLimitMetric[];
    modes?: GatewayLimitMode[];
    ids?: string[];
  }) {
    let scopes = defaultScopes(d);

    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.limit.findMany({
            ...opts,
            where: {
              instanceOid: d.instance.oid,
              scope: scopes ? { in: scopes } : undefined,
              token: d.tokenIds?.length ? { id: { in: d.tokenIds } } : undefined,
              consumer: d.consumerRefs?.length ? { ref: { in: d.consumerRefs } } : undefined,
              metric: d.metrics?.length ? { in: d.metrics } : undefined,
              mode: d.modes?.length ? { in: d.modes } : undefined,
              id: d.ids?.length ? { in: d.ids } : undefined
            },
            include: limitInclude
          })
      )
    );
  }

  async updateLimit(d: {
    instance: Instance;
    limit: Limit;
    input: {
      name?: string | null;
      amount?: number;
      interval?: GatewayLimitInput['interval'];
      mode?: GatewayLimitMode;
    };
  }) {
    let data: Prisma.LimitUpdateInput = {
      name: d.input.name,
      amount: d.input.amount,
      interval: d.input.interval && limitIntervalToDb[d.input.interval],
      mode: d.input.mode
    };

    let changesEvaluation =
      (d.input.amount !== undefined && d.input.amount != d.limit.amount) ||
      (d.input.interval !== undefined &&
        limitIntervalToDb[d.input.interval] != d.limit.interval) ||
      (d.input.mode !== undefined && d.input.mode != d.limit.mode);

    try {
      await withTransaction(async db => {
        await db.limit.update({ where: { oid: d.limit.oid }, data });

        if (changesEvaluation) {
          await Events.fire('limits.limit.updated:after', { limitOid: d.limit.oid });
        }
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;

      throw uniqueLimitConflict(
        'A limit with the same metric, interval and mode already exists for this owner.'
      );
    }

    await this.clearLimitCache({ instance: d.instance, limit: d.limit });

    return await this.getLimitById({ instance: d.instance, limitId: d.limit.id });
  }

  async deleteLimit(d: { instance: Instance; limit: Limit }) {
    let limit = await this.getLimitById({ instance: d.instance, limitId: d.limit.id });

    await db.limit.delete({ where: { oid: d.limit.oid } });
    await this.clearLimitCache({ instance: d.instance, limit: d.limit });

    return limit;
  }

  async countLimitsByToken(d: { tokenOids: bigint[] }) {
    if (!d.tokenOids.length) return new Map<bigint, number>();

    let rows = await db.limit.groupBy({
      by: ['tokenOid'],
      where: { tokenOid: { in: d.tokenOids } },
      _count: { _all: true }
    });

    return new Map(rows.map(row => [row.tokenOid!, row._count._all]));
  }

  private async resolveOwner(d: {
    instance: Instance;
    owner: LimitOwnerInput;
  }): Promise<LimitOwnerRef> {
    if (d.owner.scope == 'instance') {
      return { scope: 'instance', instanceOid: d.instance.oid };
    }

    if (d.owner.scope == 'token') {
      let token = await db.gatewayToken.findFirst({
        where: { id: d.owner.tokenId, instanceOid: d.instance.oid, kind: 'standard' }
      });
      if (!token) throw new ServiceError(notFoundError('gateway_token', d.owner.tokenId));

      return { scope: 'token', instanceOid: d.instance.oid, tokenOid: token.oid };
    }

    let consumer = await consumerService.getConsumerByRef({
      instance: d.instance,
      consumerRef: d.owner.consumerRef
    });

    return { scope: 'consumer', instanceOid: d.instance.oid, consumerOid: consumer.oid };
  }

  private async clearLimitCache(d: {
    instance: Instance;
    limit: Pick<Limit, 'scope' | 'tokenOid' | 'consumerOid'>;
  }) {
    if (d.limit.scope == 'instance') {
      await getCachedGatewayToken.clearByTagAndWait(instanceCacheTag(d.instance.id));
      return;
    }

    if (d.limit.scope == 'consumer') {
      let consumer = await db.consumer.findUniqueOrThrow({
        where: { oid: d.limit.consumerOid! }
      });

      await getCachedGatewayToken.clearByTagAndWait(
        consumerCacheTag({ instanceId: d.instance.id, consumerRef: consumer.ref })
      );
      return;
    }

    let token = await db.gatewayToken.findUniqueOrThrow({ where: { oid: d.limit.tokenOid! } });
    await getCachedGatewayToken.clearAndWait({ prefix: token.prefix });
  }
}

// Token and consumer limits stay out of the default list so the instance page is not buried in
// per-token and per-consumer rows; asking for one of them (or specific ids) opts in.
let defaultScopes = (d: {
  scopes?: GatewayLimitScope[];
  tokenIds?: string[];
  consumerRefs?: string[];
  ids?: string[];
}): GatewayLimitScope[] | undefined => {
  if (d.scopes?.length) return d.scopes;
  if (d.tokenIds?.length) return ['token'];
  if (d.consumerRefs?.length) return ['consumer'];
  if (d.ids?.length) return undefined;

  return ['instance'];
};

export let limitService = Service.create('limitService', () => new LimitServiceImpl()).build();
