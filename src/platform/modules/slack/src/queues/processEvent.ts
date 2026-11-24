import { createQueue } from '@metorial/queue';
import type { SlackEventEnvelope } from '../lib/types';
import { slackEventService } from '../services/events';

export let processSlackEventQueue = createQueue<{ envelope: SlackEventEnvelope }>({
  name: 'slack/event',
  jobOpts: { attempts: 3, backoff: { type: 'exponential', delay: 2000 } },
  workerOpts: { concurrency: 50 }
});

export let processSlackEventQueueProcessor = processSlackEventQueue.process(async data => {
  await slackEventService.handleEvent({ envelope: data.envelope });
});
