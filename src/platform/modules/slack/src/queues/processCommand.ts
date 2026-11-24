import { createQueue } from '@metorial/queue';
import type { SlackCommandPayload } from '../lib/types';
import { slackCommandService } from '../services/commands';

export let processSlackCommandQueue = createQueue<{ payload: SlackCommandPayload }>({
  name: 'slack/command',
  jobOpts: { attempts: 1 },
  workerOpts: { concurrency: 20 }
});

export let processSlackCommandQueueProcessor = processSlackCommandQueue.process(async data => {
  await slackCommandService.handle({ payload: data.payload });
});
