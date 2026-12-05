import { createQueue, QueueRetryError } from '@lowerdeck/queue';
import { env } from '@mtsrc/slates-hub-env/env';
import { fetchAndStoreAuthProfile } from '../../internal/authProfile';

export let updateProfileQueue = createQueue<{
  configId: string;
}>({
  name: 'shub/soat/upprof',
  workerOpts: { concurrency: 50 },
  redisUrl: env.service.REDIS_URL
});

export let updateProfileQueueProcessor = updateProfileQueue.process(async data => {
  let outcome = await fetchAndStoreAuthProfile({ configId: data.configId });
  if (outcome === 'not_found') throw new QueueRetryError();
});
