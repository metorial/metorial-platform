import { addAfterTransactionHook, db, type ConsumerProfile } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { isAiGatewayEnabled } from '../lib/client';
import {
  syncConsumerGroupQueue,
  syncInstanceConsumerGroupsQueue
} from '../queues/syncConsumerGroup';

let sameIds = (a: string[], b: string[]) =>
  a.length == b.length && a.every(value => b.includes(value));

// Membership events fire inside the writing transaction; the job must read the committed rows.
let enqueue = async (add: () => Promise<unknown>) => {
  if (!isAiGatewayEnabled()) return;

  await addAfterTransactionHook(add);
};

let enqueueProfile = (profile: Pick<ConsumerProfile, 'instanceOid' | 'consumerOid'>) =>
  enqueue(async () => {
    let instanceConsumer = await db.instanceConsumer.findUnique({
      where: {
        instanceOid_consumerOid: {
          instanceOid: profile.instanceOid,
          consumerOid: profile.consumerOid
        }
      },
      select: { id: true }
    });
    if (!instanceConsumer) return;

    await syncInstanceConsumerGroupsQueue.add(
      { instanceConsumerId: instanceConsumer.id },
      { id: instanceConsumer.id }
    );
  });

Fabric.listen('consumer.profile.group.added:after', async ({ consumerProfile }) =>
  enqueueProfile(consumerProfile)
);

Fabric.listen('consumer.profile.group.removed:after', async ({ consumerProfile }) =>
  enqueueProfile(consumerProfile)
);

Fabric.listen('consumer.profile.created:after', async ({ consumerProfile }) =>
  enqueueProfile(consumerProfile)
);

Fabric.listen('consumer.profile.deleted:after', async ({ consumerProfile }) =>
  enqueueProfile(consumerProfile)
);

// SSO memberships follow the groups the identity provider reports at sign-in.
Fabric.listen(
  'consumer.profile.updated:after',
  async ({ consumerProfile, previousConsumerProfile }) => {
    if (sameIds(consumerProfile.ssoGroupIds, previousConsumerProfile.ssoGroupIds)) return;

    await enqueueProfile(consumerProfile);
  }
);

Fabric.listen(
  'consumer.group.updated:after',
  async ({ consumerGroup, previousConsumerGroup }) => {
    if (
      consumerGroup.name == previousConsumerGroup.name &&
      consumerGroup.isDefault == previousConsumerGroup.isDefault &&
      sameIds(consumerGroup.ssoGroupIds, previousConsumerGroup.ssoGroupIds)
    ) {
      return;
    }

    await enqueue(() => syncConsumerGroupQueue.add({ groupId: consumerGroup.id }));
  }
);

Fabric.listen('consumer.group.archived:after', async ({ consumerGroup }) =>
  enqueue(() => syncConsumerGroupQueue.add({ groupId: consumerGroup.id }))
);
