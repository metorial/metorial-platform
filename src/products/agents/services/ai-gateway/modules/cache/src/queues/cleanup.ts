import { createCron } from '@lowerdeck/cron';
import { combineQueueProcessors, createQueue, hourlyPacedDelay } from '@lowerdeck/queue';
import { db } from '@mtsrc/ai-gateway-db';
import { env } from '../env';
import { getCacheStorage, isMissingObject } from '../lib/store';
import { retireCacheEntry } from '../services/responseCache';

let pageSize = 500;
let uploadGraceMs = 5 * 60_000;
let cleanupWorkerOpts = { concurrency: 5, limiter: { max: 10, duration: 1000 } };

let expiredQueue = createQueue<{ cursor?: string }>({
  name: 'aig/cache/cleanup/expired/many',
  redisUrl: env.service.REDIS_URL,
  workerOpts: { concurrency: 1 }
});

let retireQueue = createQueue<{ oid: string }>({
  name: 'aig/cache/cleanup/expired/single',
  redisUrl: env.service.REDIS_URL,
  workerOpts: cleanupWorkerOpts
});

let garbageQueue = createQueue<{ cursor?: string }>({
  name: 'aig/cache/cleanup/garbage',
  redisUrl: env.service.REDIS_URL,
  workerOpts: { concurrency: 1 }
});

let cleanupCron = createCron(
  {
    name: 'aig/cache/cleanup/cron',
    cron: '*/10 * * * *',
    redisUrl: env.service.REDIS_URL,
    startupJitterMs: 60_000
  },
  async () => {
    await expiredQueue.add({});
    await garbageQueue.add({});
  }
);

let expiredProcessor = expiredQueue.process(async ({ cursor }) => {
  let entries = await db.responseCacheEntry.findMany({
    where: {
      expiresAt: { lte: new Date() },
      oid: cursor ? { gt: BigInt(cursor) } : undefined
    },
    orderBy: { oid: 'asc' },
    select: { oid: true },
    take: pageSize
  });
  if (!entries.length) return;

  await retireQueue.addManyWithOps(
    entries.map(({ oid }) => ({ data: { oid: oid.toString() }, opts: { id: oid.toString() } }))
  );

  if (entries.length == pageSize) {
    await expiredQueue.add(
      { cursor: entries[entries.length - 1]!.oid.toString() },
      hourlyPacedDelay()
    );
  }
});

let retireProcessor = retireQueue.process(async ({ oid }) => {
  let entry = await db.responseCacheEntry.findUnique({
    where: { oid: BigInt(oid) },
    select: { oid: true, objectKey: true }
  });

  if (entry) await retireCacheEntry(entry, { expiresAt: { lte: new Date() } });
});

let garbageProcessor = garbageQueue.process(async ({ cursor }) => {
  let storage = getCacheStorage();
  if (!storage) return;

  // Defer removal so an upload that was in flight at purge time cannot recreate the object.
  let garbage = await db.responseCacheGarbage.findMany({
    where: {
      createdAt: { lte: new Date(Date.now() - uploadGraceMs) },
      oid: cursor ? { gt: BigInt(cursor) } : undefined
    },
    orderBy: { oid: 'asc' },
    take: pageSize
  });
  if (!garbage.length) return;

  let keys = [...new Set(garbage.map(({ objectKey }) => objectKey))];
  let deleted: Set<string>;

  try {
    let results = await storage.client.deleteObjects(storage.bucket, keys);
    deleted = new Set(
      results.filter(result => result.deleted || !result.error).map(result => result.key)
    );
  } catch (error) {
    if (!isMissingObject(error)) throw error;

    deleted = new Set(keys);
  }

  await db.responseCacheGarbage.deleteMany({
    where: {
      oid: { in: garbage.filter(row => deleted.has(row.objectKey)).map(row => row.oid) }
    }
  });

  if (garbage.length == pageSize) {
    await garbageQueue.add(
      { cursor: garbage[garbage.length - 1]!.oid.toString() },
      hourlyPacedDelay()
    );
  }
});

export let cacheQueueProcessor = combineQueueProcessors([
  cleanupCron,
  expiredProcessor,
  retireProcessor,
  garbageProcessor
]);
