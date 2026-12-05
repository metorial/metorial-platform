import { addAfterTransactionHook } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { isAiGatewayEnabled } from '../lib/client';
import { reconcileConsumersManyQueue, syncConsumerQueue } from '../queues/syncConsumer';

// Some of these events fire inside the writing transaction; the job must read the committed row.
let enqueue = async (add: () => Promise<unknown>) => {
  if (!isAiGatewayEnabled()) return;

  await addAfterTransactionHook(add);
};

Fabric.listen('consumer.updated:after', async ({ consumer }) =>
  enqueue(() => syncConsumerQueue.add({ type: 'consumer', id: consumer.id }))
);

Fabric.listen('consumer.identity.updated:after', async ({ instanceConsumer }) =>
  enqueue(() => syncConsumerQueue.add({ type: 'instance_consumer', id: instanceConsumer.id }))
);

Fabric.listen('consumer.deleted:after', async ({ consumerId }) =>
  enqueue(() => reconcileConsumersManyQueue.add({ parentRef: consumerId }))
);
