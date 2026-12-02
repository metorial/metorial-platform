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
  Prisma,
  withTransaction,
  type GatewayToken,
  type Instance,
  type Organization
} from '@mtsrc/ai-gateway-db';
import { guardrailService } from '@mtsrc/ai-gateway-module-guardrails';
import {
  maxTokenMetadataEntries,
  playgroundSessionTtlMinutes,
  type GatewayLimitInput,
  type GatewayTokenMetadata,
  type GatewayTokenStatus,
  type GuardrailPolicy,
  type PlaygroundSession
} from '@mtsrc/ai-gateway-spec';
import { getCachedGatewayToken } from '../lib/tokenCache';
import { generateGatewayToken, hashGatewayTokenSecret } from '../lib/tokenSecret';
import { consumerService } from './consumer';
import { limitService } from './limit';

let maxCreateAttempts = 5;
let playgroundTokenRetentionMs = 60 * 60 * 1000;

export let gatewayTokenInclude = {
  instance: { include: { project: true } },
  consumer: true
} as const;

let isUniqueViolation = (error: unknown) =>
  (error as { code?: string } | null)?.code == 'P2002';

let badRequest = (message: string) => new ServiceError(badRequestError({ message }));

let statusWhere = (status: GatewayTokenStatus, now: Date): Prisma.GatewayTokenWhereInput => {
  if (status == 'revoked') return { revokedAt: { not: null } };
  if (status == 'expired') return { revokedAt: null, expiresAt: { lte: now } };

  return { revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] };
};

class GatewayTokenServiceImpl {
  async createGatewayToken(d: {
    organization: Organization;
    instance: Instance;
    input: {
      name: string;
      consumerRef?: string;
      allowedModels?: string[];
      limits?: GatewayLimitInput[];
      metadata?: GatewayTokenMetadata;
      guardrails?: GuardrailPolicy | null;
      expiresAt?: Date;
      createdByRef?: string;
    };
  }) {
    this.assertExpiryInFuture(d.input.expiresAt);
    this.assertMetadataSize(d.input.metadata);
    guardrailService.assertValidPolicy(d.input.guardrails);

    let consumerRef = d.input.consumerRef?.trim();
    let consumer = consumerRef
      ? await consumerService.getConsumerByRef({ instance: d.instance, consumerRef })
      : null;

    for (let attempt = 1; ; attempt++) {
      let { prefix, secret, token, redacted } = generateGatewayToken();

      try {
        let secretHash = await hashGatewayTokenSecret(secret);

        let gatewayToken = await withTransaction(async db => {
          let gatewayToken = await db.gatewayToken.create({
            data: {
              ...getId('gatewayToken'),

              prefix,
              secretHash,
              secretRedacted: redacted,

              name: d.input.name,
              consumerOid: consumer?.oid,
              createdByRef: d.input.createdByRef,

              allowedModels: normalizeModelList(d.input.allowedModels),
              metadata: d.input.metadata ?? {},
              guardrails: d.input.guardrails ?? undefined,

              expiresAt: d.input.expiresAt,

              organizationOid: d.organization.oid,
              instanceOid: d.instance.oid
            },
            include: gatewayTokenInclude
          });

          if (d.input.limits?.length) {
            await limitService.createLimitRows({
              owner: {
                scope: 'token',
                instanceOid: d.instance.oid,
                tokenOid: gatewayToken.oid
              },
              inputs: d.input.limits,
              createdByRef: d.input.createdByRef
            });
          }

          return gatewayToken;
        });

        return { gatewayToken, secret: token };
      } catch (error) {
        if (!isUniqueViolation(error) || attempt >= maxCreateAttempts) throw error;
      }
    }
  }

  async createPlaygroundToken(d: {
    organization: Organization;
    instance: Instance;
    actorRef?: string;
    session: PlaygroundSession;
  }) {
    for (let attempt = 1; ; attempt++) {
      let { prefix, secret, token, redacted } = generateGatewayToken();

      try {
        let gatewayToken = await db.gatewayToken.create({
          data: {
            ...getId('gatewayToken'),

            prefix,
            secretHash: await hashGatewayTokenSecret(secret),
            secretRedacted: redacted,

            kind: 'playground',
            createdByRef: d.actorRef,
            name: 'Playground',
            playground: d.session,

            expiresAt: new Date(Date.now() + playgroundSessionTtlMinutes * 60 * 1000),

            organizationOid: d.organization.oid,
            instanceOid: d.instance.oid
          },
          include: gatewayTokenInclude
        });

        return { gatewayToken, secret: token };
      } catch (error) {
        if (!isUniqueViolation(error) || attempt >= maxCreateAttempts) throw error;
      }
    }
  }

  async deleteExpiredPlaygroundTokens() {
    let { count } = await db.gatewayToken.deleteMany({
      where: {
        kind: 'playground',
        expiresAt: { lt: new Date(Date.now() - playgroundTokenRetentionMs) }
      }
    });

    return { count };
  }

  async getGatewayTokenById(d: { organization: Organization; gatewayTokenId: string }) {
    let gatewayToken = await db.gatewayToken.findFirst({
      where: { id: d.gatewayTokenId, organizationOid: d.organization.oid, kind: 'standard' },
      include: gatewayTokenInclude
    });
    if (!gatewayToken) throw new ServiceError(notFoundError('gateway_token'));

    return gatewayToken;
  }

  // Includes playground tokens, which inference logs reference like any other token.
  async findGatewayTokensByIds(d: {
    organization: Organization;
    instance: Instance;
    gatewayTokenIds: string[];
  }) {
    return await db.gatewayToken.findMany({
      where: {
        id: { in: d.gatewayTokenIds },
        organizationOid: d.organization.oid,
        instanceOid: d.instance.oid
      },
      include: gatewayTokenInclude
    });
  }

  async listGatewayTokens(d: {
    organization: Organization;
    instance?: Instance;
    ids?: string[];
    consumerRefs?: string[];
    hasConsumer?: boolean;
    statuses?: GatewayTokenStatus[];
    search?: string;
  }) {
    let search = d.search?.trim();

    return Paginator.create(({ prisma }) =>
      prisma(async opts => {
        let now = new Date();

        return await db.gatewayToken.findMany({
          ...opts,
          where: {
            organizationOid: d.organization.oid,
            instanceOid: d.instance?.oid,
            id: d.ids?.length ? { in: d.ids } : undefined,
            consumer: d.consumerRefs?.length ? { ref: { in: d.consumerRefs } } : undefined,
            kind: 'standard',
            AND: [
              d.hasConsumer === undefined
                ? {}
                : { consumerOid: d.hasConsumer ? { not: null } : null },
              d.statuses ? { OR: d.statuses.map(status => statusWhere(status, now)) } : {},
              search
                ? {
                    OR: [
                      { id: search },
                      { name: { contains: search, mode: 'insensitive' } },
                      { prefix: { contains: search, mode: 'insensitive' } },
                      { consumer: { name: { contains: search, mode: 'insensitive' } } },
                      { consumer: { ref: search } },
                      { consumer: { parentRef: search } }
                    ]
                  }
                : {}
            ]
          },
          include: gatewayTokenInclude
        });
      })
    );
  }

  async updateGatewayToken(d: {
    gatewayToken: GatewayToken;
    input: {
      name?: string;
      allowedModels?: string[];
      metadata?: GatewayTokenMetadata;
      guardrails?: GuardrailPolicy | null;
      expiresAt?: Date | null;
    };
  }) {
    if (d.gatewayToken.revokedAt) {
      throw new ServiceError(
        preconditionFailedError({ message: 'A revoked gateway token cannot be updated.' })
      );
    }

    if (d.input.expiresAt) this.assertExpiryInFuture(d.input.expiresAt);
    this.assertMetadataSize(d.input.metadata);
    guardrailService.assertValidPolicy(d.input.guardrails);

    let gatewayToken = await db.gatewayToken.update({
      where: { oid: d.gatewayToken.oid },
      data: {
        name: d.input.name,
        allowedModels: d.input.allowedModels && normalizeModelList(d.input.allowedModels),
        metadata: d.input.metadata,
        guardrails: d.input.guardrails === null ? Prisma.DbNull : d.input.guardrails,
        expiresAt: d.input.expiresAt
      },
      include: gatewayTokenInclude
    });

    await getCachedGatewayToken.clearAndWait({ prefix: gatewayToken.prefix });

    return gatewayToken;
  }

  async revokeGatewayToken(d: { gatewayToken: GatewayToken }) {
    let gatewayToken = d.gatewayToken.revokedAt
      ? await db.gatewayToken.findUniqueOrThrow({
          where: { oid: d.gatewayToken.oid },
          include: gatewayTokenInclude
        })
      : await db.gatewayToken.update({
          where: { oid: d.gatewayToken.oid },
          data: { revokedAt: new Date() },
          include: gatewayTokenInclude
        });

    await getCachedGatewayToken.clearAndWait({ prefix: gatewayToken.prefix });

    return gatewayToken;
  }

  private assertExpiryInFuture(expiresAt: Date | undefined) {
    if (expiresAt && expiresAt.getTime() <= Date.now()) {
      throw badRequest('The expiry of a gateway token must be in the future.');
    }
  }

  private assertMetadataSize(metadata: GatewayTokenMetadata | undefined) {
    if (metadata && Object.keys(metadata).length > maxTokenMetadataEntries) {
      throw badRequest(
        `A gateway token can carry at most ${maxTokenMetadataEntries} metadata entries.`
      );
    }
  }
}

let normalizeModelList = (models: string[] | undefined) => [
  ...new Set((models ?? []).map(model => model.trim()).filter(Boolean))
];

export let gatewayTokenService = Service.create(
  'gatewayTokenService',
  () => new GatewayTokenServiceImpl()
).build();
