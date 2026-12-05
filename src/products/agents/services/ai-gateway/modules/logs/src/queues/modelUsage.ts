import { createCron } from '@lowerdeck/cron';
import { combineQueueProcessors, createQueue, hourlyPacedDelay } from '@lowerdeck/queue';
import { db, withTransaction } from '@mtsrc/ai-gateway-db';
import { getStore, isStoreConfigured } from '@mtsrc/ai-gateway-store';
import { env } from '../env';

let pageSize = 500;
let usageWindowDays = 30;
let hourMs = 60 * 60 * 1000;
let dayMs = 24 * hourMs;

let manyQueue = createQueue<{ cursor?: string }>({
  name: 'aig/logs/model-usage/many',
  redisUrl: env.service.REDIS_URL,
  workerOpts: { concurrency: 1 }
});

let singleQueue = createQueue<{ oid: string }>({
  name: 'aig/logs/model-usage/single',
  redisUrl: env.service.REDIS_URL,
  workerOpts: { concurrency: 5, limiter: { max: 10, duration: 1000 } }
});

let modelUsageCron = createCron(
  {
    name: 'aig/logs/model-usage/cron',
    cron: '0 * * * *',
    redisUrl: env.service.REDIS_URL,
    startupJitterMs: 60_000
  },
  async () => {
    await manyQueue.add({});
  }
);

let manyProcessor = manyQueue.process(async ({ cursor }) => {
  let instances = await db.instance.findMany({
    where: {
      modelUsageDirtyAt: { not: null },
      archivedAt: null,
      erasingAt: null,
      oid: cursor ? { gt: BigInt(cursor) } : undefined
    },
    orderBy: { oid: 'asc' },
    select: { oid: true },
    take: pageSize
  });
  if (!instances.length) return;

  let bucket = Math.floor(Date.now() / hourMs);

  await singleQueue.addManyWithOps(
    instances.map(({ oid }) => ({
      data: { oid: oid.toString() },
      opts: { id: `${oid}-${bucket}` }
    }))
  );

  if (instances.length == pageSize) {
    await manyQueue.add(
      { cursor: instances[instances.length - 1]!.oid.toString() },
      hourlyPacedDelay()
    );
  }
});

let singleProcessor = singleQueue.process(async ({ oid }) => {
  if (!isStoreConfigured()) return;

  let instance = await db.instance.findUnique({
    where: { oid: BigInt(oid) },
    select: { oid: true, id: true, logRetentionDays: true }
  });
  if (!instance) return;

  // Cleared before reading so that requests arriving while this runs mark the instance again.
  await db.instance.update({
    where: { oid: instance.oid },
    data: { modelUsageDirtyAt: null }
  });

  try {
    let store = getStore();
    await store.ready();

    let since = new Date(
      Date.now() - Math.min(usageWindowDays, instance.logRetentionDays) * dayMs
    );

    let rows = await store.inferenceLogs.aggregate<{
      _id: string;
      requests: number;
      lastUsedAt: Date;
    }>([
      {
        $match: {
          instanceId: instance.id,
          'timing.receivedAt': { $gte: since },
          status: 'succeeded',
          source: { $ne: 'playground' },
          'model.slug': { $exists: true }
        }
      },
      {
        $group: {
          _id: '$model.slug',
          requests: { $sum: 1 },
          lastUsedAt: { $max: '$timing.receivedAt' }
        }
      }
    ]);

    let models = await db.model.findMany({
      where: { slug: { in: rows.map(row => row._id) } },
      select: { oid: true, slug: true }
    });
    let modelOids = new Map(models.map(model => [model.slug, model.oid]));

    await withTransaction(async db => {
      await db.instanceModelUsage.deleteMany({ where: { instanceOid: instance.oid } });
      await db.instanceModelUsage.createMany({
        data: rows.flatMap(row => {
          let modelOid = modelOids.get(row._id);

          return modelOid
            ? [
                {
                  instanceOid: instance.oid,
                  modelOid,
                  requests: row.requests,
                  lastUsedAt: row.lastUsedAt
                }
              ]
            : [];
        })
      });
    });
  } catch (error) {
    await db.instance.update({
      where: { oid: instance.oid },
      data: { modelUsageDirtyAt: new Date() }
    });

    throw error;
  }
});

export let modelUsageQueueProcessor = combineQueueProcessors([
  manyProcessor,
  singleProcessor,
  modelUsageCron
]);
