import { createCron } from '@metorial/cron';
import { db } from '@metorial/db';
import { combineQueueProcessors, createQueue, dailyPacedDelay } from '@metorial/queue';
import { getAiGateway, ignoreNotFound, isAiGatewayEnabled } from '../lib/client';
import { toGatewayConsumer } from '../lib/consumer';
import {
  isMirrorableGroup,
  listGroupIdsOfInstanceConsumer,
  listGroupMembers
} from '../lib/consumerGroup';

let pageSize = 500;

let workerOpts = { concurrency: 5, limiter: { max: 10, duration: 1000 } };

export type ConsumerGroupSyncTarget = {
  groupId: string;
  organizationId?: string;
  instanceId?: string;
};

export let syncConsumerGroupQueue = createQueue<ConsumerGroupSyncTarget>({
  name: 'ai-gateway/sync/consumer-group',
  workerOpts
});

// Only groups the gateway already mirrors (because a ruleset was assigned to them) are synced;
// assigning a group syncs it directly.
export let syncConsumerGroupQueueProcessor = syncConsumerGroupQueue.process(async data => {
  let gateway = getAiGateway();
  if (!gateway) return;

  let group = await db.consumerGroup.findUnique({
    where: { id: data.groupId },
    include: { surface: { include: { instance: { include: { organization: true } } } } }
  });

  let organizationId = group?.surface.instance.organization.id ?? data.organizationId;
  let instanceId = group?.surface.instance.id ?? data.instanceId;
  if (!organizationId || !instanceId) return;

  let scope = { organizationId, instanceId };

  if (!group || !isMirrorableGroup(group)) {
    await ignoreNotFound(gateway.consumerGroup.delete({ ...scope, ref: data.groupId }));
    return;
  }

  let mirrored = await ignoreNotFound(
    gateway.consumerGroup.list({ ...scope, refs: [group.id] })
  );
  if (!mirrored?.length) return;

  await gateway.consumerGroup.sync({
    ...scope,
    ref: group.id,
    name: group.name,
    ssoManaged: group.ssoGroupIds.length > 0,
    members: await listGroupMembers(group)
  });
});

export let syncInstanceConsumerGroupsQueue = createQueue<{ instanceConsumerId: string }>({
  name: 'ai-gateway/sync/instance-consumer-groups',
  workerOpts
});

export let syncInstanceConsumerGroupsQueueProcessor = syncInstanceConsumerGroupsQueue.process(
  async data => {
    let gateway = getAiGateway();
    if (!gateway) return;

    let instanceConsumer = await db.instanceConsumer.findUnique({
      where: { id: data.instanceConsumerId },
      include: { consumer: true, instance: { include: { organization: true } } }
    });
    if (!instanceConsumer) return;

    await ignoreNotFound(
      gateway.consumerGroup.setConsumerMemberships({
        organizationId: instanceConsumer.instance.organization.id,
        instanceId: instanceConsumer.instance.id,
        consumer: toGatewayConsumer(instanceConsumer),
        groupRefs: await listGroupIdsOfInstanceConsumer(instanceConsumer)
      })
    );
  }
);

// Heals memberships whose change events were missed, walking the groups the gateway mirrors.
export let reconcileConsumerGroupsCron = createCron(
  {
    name: 'ai-gateway/consumer-group/reconcile/cron',
    cron: '30 4 * * *',
    startupJitterMs: 60_000
  },
  async () => {
    if (!isAiGatewayEnabled()) return;

    await reconcileConsumerGroupsManyQueue.add({});
  }
);

export let reconcileConsumerGroupsManyQueue = createQueue<{ cursor?: string }>({
  name: 'ai-gateway/consumer-group/reconcile/many',
  workerOpts: { concurrency: 1 }
});

export let reconcileConsumerGroupsManyQueueProcessor =
  reconcileConsumerGroupsManyQueue.process(async data => {
    let gateway = getAiGateway();
    if (!gateway) return;

    let page = await gateway.consumerGroup.listAll({ cursor: data.cursor, limit: pageSize });
    if (!page.items.length) return;

    await syncConsumerGroupQueue.addManyWithOps(
      page.items.map(group => ({
        data: {
          groupId: group.ref,
          organizationId: group.organizationRef,
          instanceId: group.instanceRef
        },
        opts: { id: `reconcile:${group.instanceRef}:${group.ref}` }
      }))
    );

    if (page.nextCursor) {
      await reconcileConsumerGroupsManyQueue.add(
        { cursor: page.nextCursor },
        dailyPacedDelay()
      );
    }
  });

export let consumerGroupSyncQueueProcessor = combineQueueProcessors([
  syncConsumerGroupQueueProcessor,
  syncInstanceConsumerGroupsQueueProcessor,
  reconcileConsumerGroupsCron,
  reconcileConsumerGroupsManyQueueProcessor
]);
