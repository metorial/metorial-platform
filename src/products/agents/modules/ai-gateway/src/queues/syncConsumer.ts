import { createCron } from '@metorial/cron';
import { db } from '@metorial/db';
import { combineQueueProcessors, createQueue, dailyPacedDelay } from '@metorial/queue';
import { getAiGateway, ignoreNotFound, isAiGatewayEnabled } from '../lib/client';
import { toGatewayConsumer } from '../lib/consumer';

let pageSize = 500;

let workerOpts = { concurrency: 5, limiter: { max: 10, duration: 1000 } };

export type ConsumerSyncTarget =
  { type: 'consumer'; id: string } | { type: 'instance_consumer'; id: string };

export let syncConsumerQueue = createQueue<ConsumerSyncTarget>({
  name: 'ai-gateway/sync/consumer',
  workerOpts
});

export let syncConsumerQueueProcessor = syncConsumerQueue.process(async data => {
  let gateway = getAiGateway();
  if (!gateway) return;

  if (data.type == 'consumer') {
    let instanceConsumers = await db.instanceConsumer.findMany({
      where: { consumer: { id: data.id } },
      select: { id: true }
    });

    await syncConsumerQueue.addManyWithOps(
      instanceConsumers.map(instanceConsumer => ({
        data: { type: 'instance_consumer', id: instanceConsumer.id },
        opts: { id: `instance_consumer:${instanceConsumer.id}` }
      }))
    );
    return;
  }

  let instanceConsumer = await db.instanceConsumer.findUnique({
    where: { id: data.id },
    include: { consumer: true, instance: { include: { organization: true } } }
  });
  if (!instanceConsumer) return;

  await ignoreNotFound(
    gateway.consumer.update({
      organizationId: instanceConsumer.instance.organization.id,
      instanceId: instanceConsumer.instance.id,
      ...toGatewayConsumer(instanceConsumer)
    })
  );
});

// The gateway only mirrors consumers its resources reference, so drift is found by walking the
// gateway's consumers rather than the core's.
export let reconcileConsumersCron = createCron(
  { name: 'ai-gateway/consumer/reconcile/cron', cron: '0 4 * * *', startupJitterMs: 60_000 },
  async () => {
    if (!isAiGatewayEnabled()) return;

    await reconcileConsumersManyQueue.add({});
  }
);

// With a parentRef this checks the mirrors of one deleted core consumer. Merges move instance
// consumers to the surviving consumer before the delete fires, so each mirror is checked rather
// than deleted by parent.
export let reconcileConsumersManyQueue = createQueue<{ parentRef?: string; cursor?: string }>({
  name: 'ai-gateway/consumer/reconcile/many',
  workerOpts: { concurrency: 1 }
});

export let reconcileConsumersManyQueueProcessor = reconcileConsumersManyQueue.process(
  async data => {
    let gateway = getAiGateway();
    if (!gateway) return;

    let page = await gateway.consumer.list({
      parentRef: data.parentRef,
      cursor: data.cursor,
      limit: pageSize
    });
    if (!page.items.length) return;

    await reconcileConsumerQueue.addManyWithOps(
      page.items.map(consumer => ({
        data: {
          organizationId: consumer.organizationRef,
          instanceId: consumer.instanceRef,
          ref: consumer.ref
        },
        opts: { id: consumer.ref }
      }))
    );

    if (page.nextCursor) {
      await reconcileConsumersManyQueue.add(
        { ...data, cursor: page.nextCursor },
        data.parentRef ? undefined : dailyPacedDelay()
      );
    }
  }
);

export let reconcileConsumerQueue = createQueue<{
  organizationId: string;
  instanceId: string;
  ref: string;
}>({
  name: 'ai-gateway/consumer/reconcile/single',
  workerOpts
});

export let reconcileConsumerQueueProcessor = reconcileConsumerQueue.process(async data => {
  let gateway = getAiGateway();
  if (!gateway) return;

  let instanceConsumer = await db.instanceConsumer.findFirst({
    where: { id: data.ref, instance: { id: data.instanceId } },
    include: { consumer: true }
  });

  if (!instanceConsumer) {
    await ignoreNotFound(
      gateway.consumer.delete({
        organizationId: data.organizationId,
        instanceId: data.instanceId,
        ref: data.ref
      })
    );
    return;
  }

  await ignoreNotFound(
    gateway.consumer.update({
      organizationId: data.organizationId,
      instanceId: data.instanceId,
      ...toGatewayConsumer(instanceConsumer)
    })
  );
});

export let consumerSyncQueueProcessor = combineQueueProcessors([
  syncConsumerQueueProcessor,
  reconcileConsumersCron,
  reconcileConsumersManyQueueProcessor,
  reconcileConsumerQueueProcessor
]);
