import { addAfterTransactionHook } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { isAiGatewayEnabled } from '../lib/client';
import { spendAlertMemberRemovalQueue } from '../queues/spendAlertMemberRemoval';

Fabric.listen('organization.member.deleted:after', async ({ organization, member }) => {
  if (!isAiGatewayEnabled()) return;

  await addAfterTransactionHook(() =>
    spendAlertMemberRemovalQueue.add({ organizationId: organization.id, memberId: member.id })
  );
});
