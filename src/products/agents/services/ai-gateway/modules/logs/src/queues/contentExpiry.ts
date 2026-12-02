import { createCron } from '@lowerdeck/cron';
import { combineQueueProcessors, createQueue, dailyPacedDelay } from '@lowerdeck/queue';
import {
  contentDayPrefix,
  deleteInferenceContentObjects,
  getContentStorage
} from '@mtsrc/ai-gateway-store';
import { env } from '../env';

let pageSize = 500;
let sweepDays = 7;
let dayMs = 24 * 60 * 60 * 1000;

let dayQueue = createQueue<{ prefix: string }>({
  name: 'aig/logs/content-expiry/day',
  redisUrl: env.service.REDIS_URL,
  workerOpts: { concurrency: 1 }
});

// Content documents expire through Mongo's TTL index, which cannot remove their objects. Objects are
// keyed by expiry day instead, and every past day is deleted whole. Several past days are swept on
// each run so a missed run or a failed page is picked up the next day.
export let contentExpiryCron = createCron(
  {
    name: 'aig/logs/content-expiry/cron',
    cron: '0 3 * * *',
    redisUrl: env.service.REDIS_URL,
    startupJitterMs: 60_000
  },
  async () => {
    let today = Math.floor(Date.now() / dayMs) * dayMs;
    let prefixes = Array.from({ length: sweepDays }, (_, index) =>
      contentDayPrefix(new Date(today - (index + 1) * dayMs))
    );
    let run = contentDayPrefix(new Date(today));

    await dayQueue.addManyWithOps(
      prefixes.map(prefix => ({ data: { prefix }, opts: { id: `${prefix}${run}` } }))
    );
  }
);

let dayProcessor = dayQueue.process(async ({ prefix }) => {
  let page = await getContentStorage().list(prefix, { limit: pageSize });
  if (!page.keys.length) return;

  await deleteInferenceContentObjects(page.keys.map(objectKey => ({ objectKey })));

  if (page.keys.length == pageSize) {
    await dayQueue.add({ prefix }, dailyPacedDelay());
  }
});

export let contentExpiryQueueProcessor = combineQueueProcessors([
  contentExpiryCron,
  dayProcessor
]);
