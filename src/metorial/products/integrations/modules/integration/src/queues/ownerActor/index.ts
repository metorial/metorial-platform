import { createBackfill } from '@lowerdeck/backfill';
import { combineQueueProcessors } from '@lowerdeck/queue';
import { db } from '@metorial-subspace/db';
import { metorialDb } from '@metorial-subspace/module-tenant';
import { env } from '../../env';

let itemOpts = { concurrency: 5, limiter: { max: 20, duration: 1000 } };

let resolveConsumerOwnerActorOid = async (d: {
  instanceOid: bigint | null;
  privateMetadata: unknown;
}) => {
  let metadata = d.privateMetadata as Record<string, unknown> | null;
  if (metadata?.$owner !== 'consumer' || !d.instanceOid) return null;

  let consumerFilters =
    typeof metadata.consumerId === 'string'
      ? [
          { defaultForInstanceConsumer: { id: metadata.consumerId } },
          { instanceConsumer: { id: metadata.consumerId }, isDefault: true }
        ]
      : typeof metadata.consumerProfileOid === 'string' &&
          /^\d+$/.test(metadata.consumerProfileOid)
        ? [{ consumerProfileOid: BigInt(metadata.consumerProfileOid), isDefault: true }]
        : [];
  if (!consumerFilters.length) return null;

  let instance = await db.instance.findUnique({
    where: { oid: d.instanceOid },
    select: { id: true }
  });
  if (!instance) return null;

  let consumerActor: { id: string } | null = null;
  for (let consumerFilter of consumerFilters) {
    consumerActor = await metorialDb.consumerActor.findFirst({
      where: { ...consumerFilter, instance: { id: instance.id } },
      orderBy: [{ createdAt: 'asc' }, { oid: 'asc' }],
      select: { id: true }
    });
    if (consumerActor) break;
  }
  if (!consumerActor) return null;

  let identityActor = await db.identityActor.findUnique({
    where: { id: consumerActor.id },
    select: { oid: true }
  });

  return identityActor?.oid ?? null;
};

let resolveIntegrationSetupSessionOwnerActorOid = async (session: {
  ownerActorOid: bigint | null;
  instanceOid: bigint | null;
  privateMetadata: unknown;
  integrationInstance: { identityActorOid: bigint | null };
}) =>
  session.ownerActorOid ??
  session.integrationInstance.identityActorOid ??
  (await resolveConsumerOwnerActorOid(session));

let integrationSetupSessionOwnerSelect = {
  ownerActorOid: true,
  instanceOid: true,
  privateMetadata: true,
  integrationInstance: { select: { identityActorOid: true } }
} as const;

let resolveProviderSetupSessionOwnerActorOid = async (providerSetupSessionOid: bigint) => {
  let session = await db.providerSetupSession.findUnique({
    where: { oid: providerSetupSessionOid },
    select: {
      ownerActorOid: true,
      instanceOid: true,
      privateMetadata: true,
      identity: { select: { actorOid: true } },
      integrationSetupSessionProvider: {
        select: {
          integrationSetupSession: { select: integrationSetupSessionOwnerSelect }
        }
      }
    }
  });
  if (!session) return null;
  if (session.ownerActorOid) return session.ownerActorOid;

  let integrationSetupSession =
    session.integrationSetupSessionProvider?.integrationSetupSession;

  return (
    (await resolveConsumerOwnerActorOid(session)) ??
    (integrationSetupSession
      ? await resolveIntegrationSetupSessionOwnerActorOid(integrationSetupSession)
      : null) ??
    session.identity?.actorOid ??
    null
  );
};

type OwnerReconcileResult = 'processed' | 'skipped';

let createOwnerActorBackfill = (spec: {
  key: string;
  listCandidateIds: (cursor: string | undefined, take: number) => Promise<string[]>;
  reconcile: (id: string) => Promise<OwnerReconcileResult>;
}) =>
  createBackfill({
    db,
    key: `sub/int/ownerActor/${spec.key}/v1`,
    redisUrl: env.service.REDIS_URL,
    start: 'auto',
    item: itemOpts,
    scan: async ({ cursor, take }) => {
      let ids = await spec.listCandidateIds(cursor, take);
      return { items: ids.map(id => ({ id })) };
    },
    process: item => spec.reconcile(item.id)
  });

export let reconcileIntegrationInstanceActorsBackfill = createOwnerActorBackfill({
  key: 'integrationInstance',
  listCandidateIds: async (cursor, take) => {
    let rows = await db.integrationInstance.findMany({
      where: {
        identityActorOid: null,
        integrationSetupSessions: {
          some: { privateMetadata: { path: ['$owner'], equals: 'consumer' } }
        },
        id: cursor ? { gt: cursor } : undefined
      },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    });
    return rows.map(row => row.id);
  },
  // Writes the row directly instead of firing integrationInstance.updated, so linked session
  // templates (and the sessions they spawn) only pick the actor up on the instance's next update.
  reconcile: async id => {
    let integrationInstance = await db.integrationInstance.findUnique({
      where: { id },
      select: {
        oid: true,
        tenantOid: true,
        identityActorOid: true,
        identity: { select: { actorOid: true } },
        integrationSetupSessions: {
          where: { privateMetadata: { path: ['$owner'], equals: 'consumer' } },
          orderBy: { createdAt: 'asc' },
          take: 1,
          select: { instanceOid: true, privateMetadata: true }
        }
      }
    });
    if (!integrationInstance || integrationInstance.identityActorOid) return 'skipped';

    let setupSession = integrationInstance.integrationSetupSessions[0];
    if (!setupSession) return 'skipped';

    let identityActorOid = await resolveConsumerOwnerActorOid(setupSession);
    if (!identityActorOid) return 'skipped';

    let identityActor = await db.identityActor.findUnique({
      where: { oid: identityActorOid },
      select: { tenantOid: true }
    });
    if (identityActor?.tenantOid !== integrationInstance.tenantOid) return 'skipped';

    if (
      integrationInstance.identity &&
      integrationInstance.identity.actorOid !== identityActorOid
    ) {
      return 'skipped';
    }

    await db.integrationInstance.updateMany({
      where: { oid: integrationInstance.oid, identityActorOid: null },
      data: { identityActorOid }
    });
    return 'processed';
  }
});

export let reconcileIntegrationSetupSessionOwnersBackfill = createOwnerActorBackfill({
  key: 'integrationSetupSession',
  listCandidateIds: async (cursor, take) => {
    let rows = await db.integrationSetupSession.findMany({
      where: {
        ownerActorOid: null,
        isSystemOwned: false,
        OR: [
          { integrationInstance: { identityActorOid: { not: null } } },
          { privateMetadata: { path: ['$owner'], equals: 'consumer' } }
        ],
        id: cursor ? { gt: cursor } : undefined
      },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    });
    return rows.map(row => row.id);
  },
  reconcile: async id => {
    let session = await db.integrationSetupSession.findUnique({
      where: { id },
      select: { oid: true, ...integrationSetupSessionOwnerSelect }
    });
    if (!session || session.ownerActorOid) return 'skipped';

    let ownerActorOid = await resolveIntegrationSetupSessionOwnerActorOid(session);
    if (!ownerActorOid) return 'skipped';

    await db.integrationSetupSession.updateMany({
      where: { oid: session.oid, ownerActorOid: null, isSystemOwned: false },
      data: { ownerActorOid }
    });
    return 'processed';
  }
});

export let reconcileProviderSetupSessionOwnersBackfill = createOwnerActorBackfill({
  key: 'providerSetupSession',
  listCandidateIds: async (cursor, take) => {
    let rows = await db.providerSetupSession.findMany({
      where: {
        ownerActorOid: null,
        isSystemOwned: false,
        OR: [
          { identityOid: { not: null } },
          { integrationSetupSessionProviderOid: { not: null } },
          { privateMetadata: { path: ['$owner'], equals: 'consumer' } }
        ],
        id: cursor ? { gt: cursor } : undefined
      },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    });
    return rows.map(row => row.id);
  },
  reconcile: async id => {
    let session = await db.providerSetupSession.findUnique({
      where: { id },
      select: { oid: true, ownerActorOid: true }
    });
    if (!session || session.ownerActorOid) return 'skipped';

    let ownerActorOid = await resolveProviderSetupSessionOwnerActorOid(session.oid);
    if (!ownerActorOid) return 'skipped';

    await db.providerSetupSession.updateMany({
      where: { oid: session.oid, ownerActorOid: null, isSystemOwned: false },
      data: { ownerActorOid }
    });
    return 'processed';
  }
});

export let reconcileProviderConfigOwnersBackfill = createOwnerActorBackfill({
  key: 'providerConfig',
  listCandidateIds: async (cursor, take) => {
    let rows = await db.providerConfig.findMany({
      where: {
        ownerActorOid: null,
        isSystemOwned: false,
        isDefault: false,
        isForVault: false,
        OR: [
          { providerSetupSessions: { some: {} } },
          { owningIntegrationInstanceProviderOid: { not: null } }
        ],
        id: cursor ? { gt: cursor } : undefined
      },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    });
    return rows.map(row => row.id);
  },
  reconcile: async id => {
    let config = await db.providerConfig.findUnique({
      where: { id },
      select: {
        oid: true,
        ownerActorOid: true,
        providerSetupSessions: {
          orderBy: { createdAt: 'asc' },
          take: 1,
          select: { oid: true }
        },
        owningIntegrationInstanceProvider: {
          select: { integrationInstance: { select: { identityActorOid: true } } }
        }
      }
    });
    if (!config || config.ownerActorOid) return 'skipped';

    let creatingSession = config.providerSetupSessions[0];
    let ownerActorOid =
      (creatingSession
        ? await resolveProviderSetupSessionOwnerActorOid(creatingSession.oid)
        : null) ??
      config.owningIntegrationInstanceProvider?.integrationInstance.identityActorOid;
    if (!ownerActorOid) return 'skipped';

    await db.providerConfig.updateMany({
      where: { oid: config.oid, ownerActorOid: null, isSystemOwned: false },
      data: { ownerActorOid }
    });
    return 'processed';
  }
});

export let reconcileProviderAuthConfigOwnersBackfill = createOwnerActorBackfill({
  key: 'providerAuthConfig',
  listCandidateIds: async (cursor, take) => {
    let rows = await db.providerAuthConfig.findMany({
      where: {
        ownerActorOid: null,
        isSystemOwned: false,
        isDefault: false,
        OR: [
          { providerSetupSession: { isNot: null } },
          { owningIntegrationInstanceProviderOid: { not: null } }
        ],
        id: cursor ? { gt: cursor } : undefined
      },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    });
    return rows.map(row => row.id);
  },
  reconcile: async id => {
    let authConfig = await db.providerAuthConfig.findUnique({
      where: { id },
      select: {
        oid: true,
        ownerActorOid: true,
        providerSetupSession: { select: { oid: true } },
        owningIntegrationInstanceProvider: {
          select: { integrationInstance: { select: { identityActorOid: true } } }
        }
      }
    });
    if (!authConfig || authConfig.ownerActorOid) return 'skipped';

    let ownerActorOid =
      (authConfig.providerSetupSession
        ? await resolveProviderSetupSessionOwnerActorOid(authConfig.providerSetupSession.oid)
        : null) ??
      authConfig.owningIntegrationInstanceProvider?.integrationInstance.identityActorOid;
    if (!ownerActorOid) return 'skipped';

    await db.providerAuthConfig.updateMany({
      where: { oid: authConfig.oid, ownerActorOid: null, isSystemOwned: false },
      data: { ownerActorOid }
    });
    return 'processed';
  }
});

export let reconcileMagicMcpServerBackingIdentitiesBackfill = createOwnerActorBackfill({
  key: 'magicMcpServerBacking',
  listCandidateIds: async (cursor, take) => {
    let rows = await db.magicMcpServerBacking.findMany({
      where: {
        identityOid: null,
        integrationInstance: { identityOid: { not: null } },
        id: cursor ? { gt: cursor } : undefined
      },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    });
    return rows.map(row => row.id);
  },
  reconcile: async id => {
    let backing = await db.magicMcpServerBacking.findUnique({
      where: { id },
      select: {
        oid: true,
        identityOid: true,
        integrationInstance: { select: { identityOid: true } }
      }
    });
    if (!backing || backing.identityOid) return 'skipped';

    let identityOid = backing.integrationInstance?.identityOid;
    if (!identityOid) return 'skipped';

    await db.magicMcpServerBacking.updateMany({
      where: { oid: backing.oid, identityOid: null },
      data: { identityOid }
    });
    return 'processed';
  }
});

export let ownerActorBackfills = [
  reconcileIntegrationInstanceActorsBackfill,
  reconcileIntegrationSetupSessionOwnersBackfill,
  reconcileProviderSetupSessionOwnersBackfill,
  reconcileProviderConfigOwnersBackfill,
  reconcileProviderAuthConfigOwnersBackfill,
  reconcileMagicMcpServerBackingIdentitiesBackfill
];

export let ownerActorQueues = combineQueueProcessors(
  ownerActorBackfills.map(backfill => backfill.processor)
);
