import { createCron } from '@lowerdeck/cron';
import { combineQueueProcessors, createQueue, deleteInChunks } from '@lowerdeck/queue';
import { db } from '@mtsrc/ai-gateway-db';
import { env } from '../env';

let triggerRetentionMs = 7 * 24 * 60 * 60 * 1000;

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

export let triggerCleanupProcessor = triggerCleanupQueue.process(async () => {
  let cutoff = new Date(Date.now() - triggerRetentionMs);

  let result = await deleteInChunks({
    chunkSize: 1000,
    selectKeys: async take =>
      (
        await db.spendAlertTrigger.findMany({
          where: { createdAt: { lt: cutoff } },
          select: { oid: true },
          orderBy: { createdAt: 'asc' },
          take
        })
      ).map(trigger => trigger.oid),
    deleteKeys: async oids =>
      await db.spendAlertTrigger.deleteMany({ where: { oid: { in: oids } } })
  });

  if (result.hasMore) await triggerCleanupQueue.add({}, { delay: 1_000 });
});

export let cleanupProcessor = combineQueueProcessors([
  triggerCleanupCron,
  triggerCleanupProcessor
]);
