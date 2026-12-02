import { addAfterTransactionHook } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { isAiGatewayEnabled } from '../lib/client';
import { limitAlertMemberRemovalQueue } from '../queues/limitAlertMemberRemoval';

Fabric.listen('organization.member.deleted:after', async ({ organization, member }) => {
  if (!isAiGatewayEnabled()) return;

  await addAfterTransactionHook(() =>
    limitAlertMemberRemovalQueue.add({ organizationId: organization.id, memberId: member.id })
  );
});
