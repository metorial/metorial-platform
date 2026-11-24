import { createQueue } from '@metorial/queue';
import type { SlackInteractionPayload } from '../lib/types';
import { slackInteractionService } from '../services/interactions';

export let processSlackInteractionQueue = createQueue<{ payload: SlackInteractionPayload }>({
  name: 'slack/interaction',
  jobOpts: { attempts: 1 },
  workerOpts: { concurrency: 50 }
});

export let processSlackInteractionQueueProcessor = processSlackInteractionQueue.process(
  async data => {
    await slackInteractionService.handle({ payload: data.payload });
  }
);
