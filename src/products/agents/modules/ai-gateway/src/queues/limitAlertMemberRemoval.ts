import { createQueue } from '@metorial/queue';
import { getAiGateway, ignoreNotFound } from '../lib/client';

export let limitAlertMemberRemovalQueue = createQueue<{
  organizationId: string;
  memberId: string;
}>({
  name: 'ai-gateway/limit-alert/member-removal',
  workerOpts: { concurrency: 5 }
});

export let limitAlertMemberRemovalQueueProcessor = limitAlertMemberRemovalQueue.process(
  async data => {
    let gateway = getAiGateway();
    if (!gateway) return;

    // An organization the gateway never saw has no recipients to clean up.
    await ignoreNotFound(
      gateway.limitAlertRecipient.removeMember({
        organizationId: data.organizationId,
        memberRef: data.memberId
      })
    );
  }
);
