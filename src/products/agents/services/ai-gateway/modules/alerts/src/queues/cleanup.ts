import { createCron } from '@lowerdeck/cron';
import { combineQueueProcessors, createQueue, deleteInChunks } from '@lowerdeck/queue';
import { db } from '@mtsrc/ai-gateway-db';
import { env } from '../env';

let triggerRetentionMs = 90 * 24 * 60 * 60 * 1000;
let chunkSize = 1000;
let chunkDelayMs = 1_000;

export let triggerCleanupCron = createCron(
  {
    name: 'aig/alerts/triggers/cleanup/cron',
    cron: '17 * * * *',
    redisUrl: env.service.REDIS_URL
  },
  async () => {
    await triggerCleanupQueue.add({});
  }
);

export let triggerCleanupQueue = createQueue<{}>({
  name: 'aig/alerts/triggers/cleanup',
  redisUrl: env.service.REDIS_URL,
  workerOpts: { concurrency: 1 }
});

// Retention counts from the end of the window the trigger belongs to.
export let triggerCleanupProcessor = triggerCleanupQueue.process(async () => {
  let cutoff = new Date(Date.now() - triggerRetentionMs);

  let result = await deleteInChunks({
    chunkSize,
    selectKeys: async take =>
      (
        await db.limitAlertTrigger.findMany({
          where: { windowEnd: { lt: cutoff } },
          select: { oid: true },
          orderBy: { windowEnd: 'asc' },
          take
        })
      ).map(trigger => trigger.oid),
    deleteKeys: async oids =>
      await db.limitAlertTrigger.deleteMany({ where: { oid: { in: oids } } })
  });

  if (result.hasMore) await triggerCleanupQueue.add({}, { delay: chunkDelayMs });
});

export let cleanupProcessor = combineQueueProcessors([
  triggerCleanupCron,
  triggerCleanupProcessor
]);
