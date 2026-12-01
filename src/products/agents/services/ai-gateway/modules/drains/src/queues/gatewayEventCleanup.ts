import { createCron } from '@lowerdeck/cron';
import { combineQueueProcessors, createQueue, hourlyPacedDelay } from '@lowerdeck/queue';
import { db } from '@mtsrc/ai-gateway-db';
import { env } from '../env';

let pageSize = 500;

let retentionMs = 7 * 24 * 60 * 60_000;

export let gatewayEventCleanupCron = createCron(
  {
    name: 'aig/gateway-event/cleanup/cron',
    cron: '0 * * * *',
    redisUrl: env.service.REDIS_URL
  },
  async () => {
    await gatewayEventCleanupQueue.add({});
  }
);

export let gatewayEventCleanupQueue = createQueue<{}>({
  name: 'aig/gateway-event/cleanup',
  redisUrl: env.service.REDIS_URL,
  workerOpts: { concurrency: 1 }
});

export let gatewayEventCleanupProcessor = gatewayEventCleanupQueue.process(async () => {
  let events = await db.gatewayEventOutbox.findMany({
    where: { createdAt: { lt: new Date(Date.now() - retentionMs) } },
    orderBy: { createdAt: 'asc' },
    take: pageSize,
    select: { oid: true }
  });
  if (!events.length) return;

  await db.gatewayEventOutbox.deleteMany({
    where: { oid: { in: events.map(event => event.oid) } }
  });

  if (events.length == pageSize) {
    await gatewayEventCleanupQueue.add({}, hourlyPacedDelay());
  }
});

export let gatewayEventCleanupQueueProcessor = combineQueueProcessors([
  gatewayEventCleanupCron,
  gatewayEventCleanupProcessor
]);
