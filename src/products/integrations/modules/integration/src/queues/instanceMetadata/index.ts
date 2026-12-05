import { createBackfill } from '@lowerdeck/backfill';
import { combineQueueProcessors } from '@lowerdeck/queue';
import { db } from '@metorial-subspace/db';
import { env } from '../../env';

let pendingPurposeWhere = {
  purpose: 'standard' as const,
  OR: [
    { isMagicMcpBacking: true },
    { isAdapterBacking: true },
    { ownerActor: { type: 'consumer' as const } }
  ]
};

export let integrationInstancePurposeBackfill = createBackfill({
  db,
  key: 'sub/int/instanceMetadata/purpose/v1',
  redisUrl: env.service.REDIS_URL,
  start: 'auto',
  item: { concurrency: 5, limiter: { max: 20, duration: 1000 } },
  scan: async ({ cursor, take }) => ({
    items: await db.integrationInstance.findMany({
      where: {
        ...pendingPurposeWhere,
        id: cursor ? { gt: cursor } : undefined
      },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    })
  }),
  remaining: () => db.integrationInstance.count({ where: pendingPurposeWhere }),
  process: async item => {
    let integrationInstance = await db.integrationInstance.findUnique({
      where: { id: item.id },
      include: { ownerActor: { select: { type: true } } }
    });
    if (!integrationInstance || integrationInstance.purpose !== 'standard') return 'skipped';

    let data = integrationInstance.isMagicMcpBacking
      ? { purpose: 'magic_mcp_backing' as const, origin: 'magic_mcp' as const }
      : integrationInstance.isAdapterBacking
        ? { purpose: 'adapter_backing' as const, origin: 'system' as const }
        : integrationInstance.ownerActor?.type === 'consumer'
          ? {
              purpose: 'consumer_connection' as const,
              origin: 'portal' as const,
              createdByActorOid:
                integrationInstance.createdByActorOid ?? integrationInstance.ownerActorOid
            }
          : null;
    if (!data) return 'skipped';

    await db.integrationInstance.updateMany({
      where: { oid: integrationInstance.oid, purpose: 'standard' },
      data: { ...data, origin: integrationInstance.origin ?? data.origin }
    });

    return 'processed';
  }
});

export let instanceMetadataBackfills = [integrationInstancePurposeBackfill];

export let instanceMetadataQueues = combineQueueProcessors(
  instanceMetadataBackfills.map(backfill => backfill.processor)
);
