import { createCron } from '@lowerdeck/cron';
import { combineQueueProcessors, createQueue, pacedDelay } from '@lowerdeck/queue';
import { db } from '@mtsrc/ai-gateway-db';
import { env } from '../env';
import { exportPartQueue } from './exportPart';

let pageSize = 500;

let idleGraceMs = 60_000;

export let exportStalledCron = createCron(
  {
    name: 'aig/export/stalled/cron',
    cron: '* * * * *',
    redisUrl: env.service.REDIS_URL
  },
  async () => {
    await exportStalledManyQueue.add({});
  }
);

export let exportStalledManyQueue = createQueue<{ cursor?: string }>({
  name: 'aig/export/stalled/many',
  redisUrl: env.service.REDIS_URL,
  workerOpts: { concurrency: 1 }
});

// Exports whose next part job was lost: a running export with no live lease, or a queued export
// nobody picked up. The lease makes a duplicate job harmless.
export let exportStalledManyProcessor = exportStalledManyQueue.process(async data => {
  let now = new Date();
  let idleSince = new Date(now.getTime() - idleGraceMs);

  let stalled = await db.gatewayExport.findMany({
    where: {
      oid: data.cursor ? { gt: BigInt(data.cursor) } : undefined,
      updatedAt: { lt: idleSince },
      OR: [
        { status: 'running', OR: [{ leaseExpiresAt: null }, { leaseExpiresAt: { lt: now } }] },
        { status: 'queued' }
      ]
    },
    orderBy: { oid: 'asc' },
    take: pageSize,
    select: { oid: true, id: true, parts: true }
  });
  if (!stalled.length) return;

  await exportPartQueue.addManyWithOps(
    stalled.map(gatewayExport => ({
      data: { exportId: gatewayExport.id, part: gatewayExport.parts.length + 1 },
      opts: { deduplication: { id: `stalled:${gatewayExport.id}` } }
    }))
  );

  if (stalled.length == pageSize) {
    await exportStalledManyQueue.add(
      { cursor: stalled[stalled.length - 1]!.oid.toString() },
      pacedDelay({ baseMs: 250, jitterMs: 750 })
    );
  }
});

export let exportStalledProcessors = combineQueueProcessors([
  exportStalledCron,
  exportStalledManyProcessor
]);
