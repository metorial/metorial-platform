import { createBackfill } from '@lowerdeck/backfill';
import { combineQueueProcessors } from '@lowerdeck/queue';
import { db, Prisma } from '@metorial-subspace/db';
import { env } from '../../env';

let itemOpts = { concurrency: 5, limiter: { max: 20, duration: 1000 } };

let consumerActor = {
  type: { in: ['consumer', 'organization_member'] }
} satisfies Prisma.IdentityActorWhereInput;

let consumerActorOid = (
  actor: { oid: bigint; type: string } | null | undefined
): bigint | null =>
  actor?.type === 'consumer' || actor?.type === 'organization_member' ? actor.oid : null;

let actorSelect = { select: { oid: true, type: true } } as const;

type ResourceOwnerReconcilerSpec = {
  key: string;
  listCandidateIds: (cursor: string | undefined, take: number) => Promise<string[]>;
  reconcile: (id: string) => Promise<'processed' | 'skipped'>;
};

let createResourceOwnerReconciler = (spec: ResourceOwnerReconcilerSpec) =>
  createBackfill({
    db,
    key: `sub/int/resourceOwner/${spec.key}/v1`,
    redisUrl: env.service.REDIS_URL,
    start: 'auto',
    item: itemOpts,
    scan: async ({ cursor, take }) => {
      let ids = await spec.listCandidateIds(cursor, take);
      return { items: ids.map(id => ({ id })) };
    },
    process: item => spec.reconcile(item.id)
  });

let cursorWhere = (cursor: string | undefined) => (cursor ? { gt: cursor } : undefined);

let integrationInstanceOwners = createResourceOwnerReconciler({
  key: 'integrationInstance',
  listCandidateIds: async (cursor, take) => {
    let rows = await db.integrationInstance.findMany({
      where: {
        ownerActorOid: null,
        isSystemOwned: false,
        identityActor: consumerActor,
        id: cursorWhere(cursor)
      },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    });
    return rows.map(row => row.id);
  },
  reconcile: async id => {
    let row = await db.integrationInstance.findUnique({
      where: { id },
      select: { oid: true, ownerActorOid: true, identityActor: actorSelect }
    });
    let ownerActorOid = consumerActorOid(row?.identityActor);
    if (!row || row.ownerActorOid || !ownerActorOid) return 'skipped';

    await db.integrationInstance.updateMany({
      where: { oid: row.oid, ownerActorOid: null, isSystemOwned: false },
      data: { ownerActorOid }
    });
    return 'processed';
  }
});

let integrationInstanceGroupOwners = createResourceOwnerReconciler({
  key: 'integrationInstanceGroup',
  listCandidateIds: async (cursor, take) => {
    let rows = await db.integrationInstanceGroup.findMany({
      where: {
        ownerActorOid: null,
        isSystemOwned: false,
        identityActor: consumerActor,
        id: cursorWhere(cursor)
      },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    });
    return rows.map(row => row.id);
  },
  reconcile: async id => {
    let row = await db.integrationInstanceGroup.findUnique({
      where: { id },
      select: { oid: true, ownerActorOid: true, identityActor: actorSelect }
    });
    let ownerActorOid = consumerActorOid(row?.identityActor);
    if (!row || row.ownerActorOid || !ownerActorOid) return 'skipped';

    await db.integrationInstanceGroup.updateMany({
      where: { oid: row.oid, ownerActorOid: null, isSystemOwned: false },
      data: { ownerActorOid }
    });
    return 'processed';
  }
});

let sessionTemplateOwners = createResourceOwnerReconciler({
  key: 'sessionTemplate',
  listCandidateIds: async (cursor, take) => {
    let rows = await db.sessionTemplate.findMany({
      where: {
        ownerActorOid: null,
        isSystemOwned: false,
        OR: [
          { identityActor: consumerActor },
          { integrationInstance: { ownerActorOid: { not: null } } },
          { integrationInstanceGroup: { ownerActorOid: { not: null } } }
        ],
        id: cursorWhere(cursor)
      },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    });
    return rows.map(row => row.id);
  },
  reconcile: async id => {
    let row = await db.sessionTemplate.findUnique({
      where: { id },
      select: {
        oid: true,
        ownerActorOid: true,
        identityActor: actorSelect,
        integrationInstance: { select: { ownerActorOid: true } },
        integrationInstanceGroup: { select: { ownerActorOid: true } }
      }
    });
    if (!row || row.ownerActorOid) return 'skipped';

    let ownerActorOid =
      row.integrationInstance?.ownerActorOid ??
      row.integrationInstanceGroup?.ownerActorOid ??
      consumerActorOid(row.identityActor);
    if (!ownerActorOid) return 'skipped';

    await db.sessionTemplate.updateMany({
      where: { oid: row.oid, ownerActorOid: null, isSystemOwned: false },
      data: { ownerActorOid }
    });
    return 'processed';
  }
});

let ephemeralManagedSessionOwners = createResourceOwnerReconciler({
  key: 'ephemeralManagedSession',
  listCandidateIds: async (cursor, take) => {
    let rows = await db.ephemeralManagedSession.findMany({
      where: {
        ownerActorOid: null,
        isSystemOwned: false,
        OR: [{ actor: consumerActor }, { sessionTemplate: { ownerActorOid: { not: null } } }],
        id: cursorWhere(cursor)
      },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    });
    return rows.map(row => row.id);
  },
  reconcile: async id => {
    let row = await db.ephemeralManagedSession.findUnique({
      where: { id },
      select: {
        oid: true,
        ownerActorOid: true,
        actor: actorSelect,
        sessionTemplate: { select: { ownerActorOid: true } }
      }
    });
    if (!row || row.ownerActorOid) return 'skipped';

    let ownerActorOid = row.sessionTemplate.ownerActorOid ?? consumerActorOid(row.actor);
    if (!ownerActorOid) return 'skipped';

    await db.ephemeralManagedSession.updateMany({
      where: { oid: row.oid, ownerActorOid: null, isSystemOwned: false },
      data: { ownerActorOid }
    });
    return 'processed';
  }
});

let sessionOwners = createResourceOwnerReconciler({
  key: 'session',
  listCandidateIds: async (cursor, take) => {
    let rows = await db.session.findMany({
      where: {
        ownerActorOid: null,
        isSystemOwned: false,
        OR: [
          { identityActor: consumerActor },
          { ephemeralManagedSession: { ownerActorOid: { not: null } } }
        ],
        id: cursorWhere(cursor)
      },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    });
    return rows.map(row => row.id);
  },
  reconcile: async id => {
    let row = await db.session.findUnique({
      where: { id },
      select: {
        oid: true,
        ownerActorOid: true,
        identityActor: actorSelect,
        ephemeralManagedSession: { select: { ownerActorOid: true } }
      }
    });
    if (!row || row.ownerActorOid) return 'skipped';

    let ownerActorOid =
      row.ephemeralManagedSession?.ownerActorOid ?? consumerActorOid(row.identityActor);
    if (!ownerActorOid) return 'skipped';

    await db.session.updateMany({
      where: { oid: row.oid, ownerActorOid: null, isSystemOwned: false },
      data: { ownerActorOid }
    });
    return 'processed';
  }
});

let magicMcpServerBackingOwners = createResourceOwnerReconciler({
  key: 'magicMcpServerBacking',
  listCandidateIds: async (cursor, take) => {
    let rows = await db.magicMcpServerBacking.findMany({
      where: {
        ownerActorOid: null,
        isSystemOwned: false,
        OR: [
          { actor: consumerActor },
          { integrationInstance: { ownerActorOid: { not: null } } }
        ],
        id: cursorWhere(cursor)
      },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    });
    return rows.map(row => row.id);
  },
  reconcile: async id => {
    let row = await db.magicMcpServerBacking.findUnique({
      where: { id },
      select: {
        oid: true,
        ownerActorOid: true,
        actor: actorSelect,
        integrationInstance: { select: { ownerActorOid: true } }
      }
    });
    if (!row || row.ownerActorOid) return 'skipped';

    let ownerActorOid = row.integrationInstance.ownerActorOid ?? consumerActorOid(row.actor);
    if (!ownerActorOid) return 'skipped';

    await db.magicMcpServerBacking.updateMany({
      where: { oid: row.oid, ownerActorOid: null, isSystemOwned: false },
      data: { ownerActorOid }
    });
    return 'processed';
  }
});

let magicMcpEndpointBackingOwners = createResourceOwnerReconciler({
  key: 'magicMcpEndpointBacking',
  listCandidateIds: async (cursor, take) => {
    let rows = await db.magicMcpEndpointBacking.findMany({
      where: {
        ownerActorOid: null,
        isSystemOwned: false,
        actor: consumerActor,
        id: cursorWhere(cursor)
      },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    });
    return rows.map(row => row.id);
  },
  reconcile: async id => {
    let row = await db.magicMcpEndpointBacking.findUnique({
      where: { id },
      select: { oid: true, ownerActorOid: true, actor: actorSelect }
    });
    let ownerActorOid = consumerActorOid(row?.actor);
    if (!row || row.ownerActorOid || !ownerActorOid) return 'skipped';

    await db.magicMcpEndpointBacking.updateMany({
      where: { oid: row.oid, ownerActorOid: null, isSystemOwned: false },
      data: { ownerActorOid }
    });
    return 'processed';
  }
});

let resourceOwnerReconcilers = [
  integrationInstanceOwners,
  integrationInstanceGroupOwners,
  sessionTemplateOwners,
  ephemeralManagedSessionOwners,
  sessionOwners,
  magicMcpServerBackingOwners,
  magicMcpEndpointBackingOwners
];

export let resourceOwnerBackfills = resourceOwnerReconcilers;

export let resourceOwnerQueues = combineQueueProcessors(
  resourceOwnerBackfills.map(backfill => backfill.processor)
);
