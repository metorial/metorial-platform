import { createBackfill } from '@lowerdeck/backfill';
import { LockAcquisitionError } from '@lowerdeck/lock';
import { getConfig } from '@metorial/config';
import { db } from '@metorial/db';
import { combineQueueProcessors, QueueRetryError } from '@metorial/queue';
import { ensureMagicMcpEndpointBacking, ensureMagicMcpServerBacking } from '../../lib/backing';
import { isIntegrationInstanceUnavailableError } from '../../lib/integrationInstanceUnavailable';

let pendingBackingWhere = {
  status: 'active' as const,
  OR: [{ hasSubspaceBacking: false }, { isSubspaceBackingReconciling: true }]
};

let runBackfillSafely = async (backfill: () => Promise<unknown>) => {
  try {
    await backfill();
  } catch (error) {
    // Another worker is upserting the same backing; a quiet retry lets it finish first.
    if (error instanceof LockAcquisitionError) throw new QueueRetryError();
    if (!isIntegrationInstanceUnavailableError(error)) throw error;
    return 'skipped' as const;
  }
};

// A removed integration instance can't be backed until the user reconnects, so those rows are
// skipped and stay unbacked. That is why there is no remaining() check: it would never reach zero.
export let magicMcpServerBackingBackfill = createBackfill({
  db,
  key: 'magic/backing/server/v1',
  redisUrl: getConfig().redisUrl,
  scan: async ({ cursor, take }) => ({
    items: await db.magicMcpServer.findMany({
      where: { ...pendingBackingWhere, id: cursor ? { gt: cursor } : undefined },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    })
  }),
  count: () => db.magicMcpServer.count({ where: pendingBackingWhere }),
  process: async item => {
    let server = await db.magicMcpServer.findUnique({
      where: { id: item.id },
      include: { instance: true }
    });
    if (!server || server.status !== 'active') return 'skipped';
    if (server.hasSubspaceBacking && !server.isSubspaceBackingReconciling) return 'skipped';

    return runBackfillSafely(() =>
      ensureMagicMcpServerBacking({
        instance: server.instance,
        server,
        isReconciliation: true
      })
    );
  }
});

export let magicMcpEndpointBackingBackfill = createBackfill({
  db,
  key: 'magic/backing/endpoint/v1',
  redisUrl: getConfig().redisUrl,
  scan: async ({ cursor, take }) => ({
    items: await db.magicMcpEndpoint.findMany({
      where: { ...pendingBackingWhere, id: cursor ? { gt: cursor } : undefined },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    })
  }),
  count: () => db.magicMcpEndpoint.count({ where: pendingBackingWhere }),
  process: async item => {
    let endpoint = await db.magicMcpEndpoint.findUnique({
      where: { id: item.id },
      include: { instance: true }
    });
    if (!endpoint || endpoint.status !== 'active') return 'skipped';
    if (endpoint.hasSubspaceBacking && !endpoint.isSubspaceBackingReconciling)
      return 'skipped';

    return runBackfillSafely(() =>
      ensureMagicMcpEndpointBacking({
        instance: endpoint.instance,
        endpoint,
        isReconciliation: true
      })
    );
  }
});

export let magicBackingBackfillQueueProcessor = combineQueueProcessors([
  magicMcpServerBackingBackfill.processor,
  magicMcpEndpointBackingBackfill.processor
]);
