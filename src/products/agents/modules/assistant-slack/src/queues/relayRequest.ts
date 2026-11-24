import { createQueue } from '@metorial/queue';
import { relaySlackRequest } from '../internal/relay';

export let relaySlackRequestQueue = createQueue<{
  requestId: string;
  previousRunId?: string | null;
}>({
  name: 'pas/slack/relay',
  jobOpts: { attempts: 1 },
  workerOpts: { concurrency: 100 }
});

export let relaySlackRequestQueueProcessor = relaySlackRequestQueue.process(async data => {
  await relaySlackRequest(data);
});
