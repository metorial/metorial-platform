import { createQueue } from '@metorial/queue';
import { getAiGateway, ignoreNotFound } from '../lib/client';

export let spendAlertMemberRemovalQueue = createQueue<{
  organizationId: string;
  memberId: string;
}>({
  name: 'ai-gateway/spend-alert/member-removal',
  workerOpts: { concurrency: 5 }
});

export let spendAlertMemberRemovalQueueProcessor = spendAlertMemberRemovalQueue.process(
  async data => {
    let gateway = getAiGateway();
    if (!gateway) return;

    // An organization the gateway never saw has no alerts to clean up.
    await ignoreNotFound(
      gateway.spendAlert.removeMember({
        organizationId: data.organizationId,
        memberRef: data.memberId
      })
    );
  }
);
