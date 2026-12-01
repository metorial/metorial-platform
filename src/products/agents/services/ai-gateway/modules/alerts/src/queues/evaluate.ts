import { createCron } from '@lowerdeck/cron';
import { combineQueueProcessors, createQueue } from '@lowerdeck/queue';
import { db } from '@mtsrc/ai-gateway-db';
import { env } from '../env';
import { evaluateInstanceAlerts } from '../internal/evaluate';

let pageSize = 500;

export let evaluateCron = createCron(
  {
    name: 'aig/alerts/evaluate',
    cron: '* * * * *',
    redisUrl: env.service.REDIS_URL
  },
  async () => {
    await evaluateManyQueue.add({ minute: Math.floor(Date.now() / 60_000) });
  }
);

export let evaluateManyQueue = createQueue<{ minute: number; cursor?: string }>({
  name: 'aig/alerts/evaluate/many',
  redisUrl: env.service.REDIS_URL,
  workerOpts: { concurrency: 1 }
});

export let evaluateManyProcessor = evaluateManyQueue.process(async data => {
  let instances = await db.instance.findMany({
    where: {
      archivedAt: null,
      spendAlerts: { some: { enabled: true } },
      oid: data.cursor ? { gt: BigInt(data.cursor) } : undefined
    },
    orderBy: { oid: 'asc' },
    take: pageSize,
    select: { oid: true, id: true }
  });

  if (!instances.length) return;

  await evaluateInstanceQueue.addManyWithOps(
    instances.map(instance => ({
      data: { instanceId: instance.id },
      opts: { id: `${instance.id}:${data.minute}` }
    }))
  );

  if (instances.length == pageSize) {
    await evaluateManyQueue.add({
      minute: data.minute,
      cursor: instances[instances.length - 1]!.oid.toString()
    });
  }
});

export let evaluateInstanceQueue = createQueue<{ instanceId: string }>({
  name: 'aig/alerts/evaluate-instance',
  redisUrl: env.service.REDIS_URL,
  workerOpts: { concurrency: 5, limiter: { max: 20, duration: 1000 } }
});

export let evaluateInstanceProcessor = evaluateInstanceQueue.process(async data => {
  await evaluateInstanceAlerts({ instanceId: data.instanceId });
});

export let evaluateProcessor = combineQueueProcessors([
  evaluateCron,
  evaluateManyProcessor,
  evaluateInstanceProcessor
]);
