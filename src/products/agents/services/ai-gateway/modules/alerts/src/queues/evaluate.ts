import { createCron } from '@lowerdeck/cron';
import { combineQueueProcessors, createQueue } from '@lowerdeck/queue';
import { db } from '@mtsrc/ai-gateway-db';
import { env } from '../env';
import { evaluateLimitAlerts } from '../internal/evaluate';

let pageSize = 500;
let leaseMs = 60_000;
let pageDelayMs = 1_000;

export let evaluateCron = createCron(
  {
    name: 'aig/alerts/evaluate',
    cron: '* * * * *',
    redisUrl: env.service.REDIS_URL
  },
  async () => {
    let startedAt = Date.now();

    await evaluateManyQueue.add(
      { startedAt },
      { id: `evaluate:${Math.floor(startedAt / 60_000)}` }
    );
  }
);

export let evaluateManyQueue = createQueue<{ startedAt: number }>({
  name: 'aig/alerts/evaluate/many',
  redisUrl: env.service.REDIS_URL,
  workerOpts: { concurrency: 1 }
});

// Alerts are claimed by pushing nextEvaluateAt past the lease, so a page that fails or a
// following run never evaluates the same alert twice; the chunk then sets the real next time.
export let evaluateManyProcessor = evaluateManyQueue.process(async data => {
  let startedAt = new Date(data.startedAt);
  let due = { enabled: true, instance: { archivedAt: null } };

  let never = await db.limitAlert.findMany({
    where: { ...due, nextEvaluateAt: null },
    orderBy: { oid: 'asc' },
    take: pageSize,
    select: { oid: true }
  });

  let scheduled =
    never.length < pageSize
      ? await db.limitAlert.findMany({
          where: { ...due, nextEvaluateAt: { lte: startedAt } },
          orderBy: { oid: 'asc' },
          take: pageSize - never.length,
          select: { oid: true }
        })
      : [];

  let oids = [...never, ...scheduled].map(alert => alert.oid);
  if (!oids.length) return;

  await db.limitAlert.updateMany({
    where: { oid: { in: oids } },
    data: { nextEvaluateAt: new Date(Date.now() + leaseMs) }
  });

  await evaluateChunkQueue.add({ alertOids: oids.map(oid => oid.toString()) });

  if (oids.length == pageSize) {
    await evaluateManyQueue.add({ startedAt: data.startedAt }, { delay: pageDelayMs });
  }
});

export let evaluateChunkQueue = createQueue<{ alertOids: string[] }>({
  name: 'aig/alerts/evaluate/chunk',
  redisUrl: env.service.REDIS_URL,
  workerOpts: { concurrency: 5, limiter: { max: 20, duration: 1000 } }
});

export let evaluateChunkProcessor = evaluateChunkQueue.process(async data => {
  await evaluateLimitAlerts({ alertOids: data.alertOids.map(oid => BigInt(oid)) });
});

export let evaluateProcessor = combineQueueProcessors([
  evaluateCron,
  evaluateManyProcessor,
  evaluateChunkProcessor
]);
