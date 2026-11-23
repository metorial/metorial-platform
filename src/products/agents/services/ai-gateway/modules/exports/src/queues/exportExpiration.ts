import { createCron } from '@lowerdeck/cron';
import { combineQueueProcessors, createQueue, hourlyPacedDelay } from '@lowerdeck/queue';
import { db } from '@mtsrc/ai-gateway-db';
import { env } from '../env';
import { getExportStore } from '../lib/store';

let pageSize = 500;

let orphanUploadAgeMs = 24 * 60 * 60_000;

let workerOpts = { concurrency: 5, limiter: { max: 10, duration: 1000 } };

export let exportExpirationCron = createCron(
  {
    name: 'aig/export/expiration/cron',
    cron: '0 * * * *',
    redisUrl: env.service.REDIS_URL,
    startupJitterMs: 60_000
  },
  async () => {
    await exportExpirationManyQueue.add({});
    await exportOrphanUploadsQueue.add({});
  }
);

export let exportExpirationManyQueue = createQueue<{ cursor?: string }>({
  name: 'aig/export/expiration/many',
  redisUrl: env.service.REDIS_URL,
  workerOpts: { concurrency: 1 }
});

export let exportExpirationManyProcessor = exportExpirationManyQueue.process(async data => {
  let exports = await db.gatewayExport.findMany({
    where: {
      expiresAt: { lte: new Date() },
      id: data.cursor ? { gt: data.cursor } : undefined
    },
    orderBy: { id: 'asc' },
    take: pageSize,
    select: { id: true }
  });
  if (!exports.length) return;

  await exportExpirationSingleQueue.addManyWithOps(
    exports.map(gatewayExport => ({
      data: { exportId: gatewayExport.id },
      opts: { id: gatewayExport.id }
    }))
  );

  if (exports.length == pageSize) {
    await exportExpirationManyQueue.add(
      { cursor: exports[exports.length - 1]!.id },
      hourlyPacedDelay()
    );
  }
});

export let exportExpirationSingleQueue = createQueue<{ exportId: string }>({
  name: 'aig/export/expiration/single',
  redisUrl: env.service.REDIS_URL,
  workerOpts
});

export let exportExpirationSingleProcessor = exportExpirationSingleQueue.process(
  async data => {
    let gatewayExport = await db.gatewayExport.findUnique({ where: { id: data.exportId } });
    if (!gatewayExport || gatewayExport.expiresAt > new Date()) return;

    let store = getExportStore();
    if (store) {
      if (gatewayExport.uploadId) {
        await store.abort(gatewayExport.objectKey, gatewayExport.uploadId);
      }
      await store.delete(gatewayExport.objectKey);
    }

    await db.gatewayExport.deleteMany({ where: { oid: gatewayExport.oid } });
  }
);

// Uploads no active export knows about, for example started by a worker that died before it could
// record the upload id.
export let exportOrphanUploadsQueue = createQueue<{}>({
  name: 'aig/export/orphans/many',
  redisUrl: env.service.REDIS_URL,
  workerOpts: { concurrency: 1 }
});

export let exportOrphanUploadsProcessor = exportOrphanUploadsQueue.process(async () => {
  let store = getExportStore();
  if (!store) return;

  let cutoff = Date.now() - orphanUploadAgeMs;
  let uploads = (await store.listUploads('exports/')).filter(
    upload => !upload.initiated || upload.initiated.getTime() < cutoff
  );
  if (!uploads.length) return;

  let known = new Set(
    (
      await db.gatewayExport.findMany({
        where: {
          uploadId: { in: uploads.map(upload => upload.uploadId) },
          status: { in: ['queued', 'running'] }
        },
        select: { uploadId: true }
      })
    ).map(gatewayExport => gatewayExport.uploadId)
  );

  let orphans = uploads.filter(upload => !known.has(upload.uploadId)).slice(0, pageSize);

  await exportOrphanUploadAbortQueue.addManyWithOps(
    orphans.map(upload => ({
      data: { key: upload.key, uploadId: upload.uploadId },
      opts: { id: upload.uploadId }
    }))
  );
});

export let exportOrphanUploadAbortQueue = createQueue<{ key: string; uploadId: string }>({
  name: 'aig/export/orphans/single',
  redisUrl: env.service.REDIS_URL,
  workerOpts
});

export let exportOrphanUploadAbortProcessor = exportOrphanUploadAbortQueue.process(
  async data => {
    await getExportStore()?.abort(data.key, data.uploadId);
  }
);

export let exportExpirationProcessors = combineQueueProcessors([
  exportExpirationCron,
  exportExpirationManyProcessor,
  exportExpirationSingleProcessor,
  exportOrphanUploadsProcessor,
  exportOrphanUploadAbortProcessor
]);
