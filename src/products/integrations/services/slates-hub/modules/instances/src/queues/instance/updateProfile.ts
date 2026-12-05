import { createQueue, QueueRetryError } from '@lowerdeck/queue';
import { env } from '@mtsrc/slates-hub-env/env';
import { fetchAndStoreAuthProfile } from '../../internal/authProfile';

let PROFILE_FETCH_ATTEMPTS = 5;

export let updateProfileQueue = createQueue<{
  configId: string;
}>({
  name: 'shub/soat/upprof',
  jobOpts: { attempts: PROFILE_FETCH_ATTEMPTS },
  workerOpts: { concurrency: 5, limiter: { max: 10, duration: 1000 } },
  redisUrl: env.service.REDIS_URL
});

export let enqueueAuthProfileUpdate = async (d: { configId: string }) =>
  await updateProfileQueue.add(d, { deduplication: { id: d.configId } });

export let updateProfileQueueProcessor = updateProfileQueue.process(async (data, job) => {
  let retryTransient = job.attemptsMade + 1 < (job.opts.attempts ?? PROFILE_FETCH_ATTEMPTS);
  let outcome = await fetchAndStoreAuthProfile({ configId: data.configId, retryTransient });

  if (outcome === 'retryable' || (outcome === 'deferred' && retryTransient)) {
    throw new QueueRetryError();
  }
});
