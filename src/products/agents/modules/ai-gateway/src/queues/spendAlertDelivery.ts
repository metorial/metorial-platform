import { createCron } from '@metorial/cron';
import { db } from '@metorial/db';
import { notificationService } from '@metorial/module-organization';
import { combineQueueProcessors, createQueue } from '@metorial/queue';
import {
  getAiGateway,
  requireAiGateway,
  type AiGatewaySpendAlertTrigger
} from '../lib/client';
import { resolveAlertRecipientIds } from '../lib/spendAlertMembers';
import { buildSpendAlertNotification } from '../lib/spendAlertNotification';
import { aiGatewayConsumerService } from '../services/aiGatewayConsumer';

let batchSize = 100;
let giveUpAfterMs = 24 * 60 * 60 * 1000;
let triggeredKind = 'ai_gateway.spend_alert.triggered';

type QueuedTrigger = Omit<
  AiGatewaySpendAlertTrigger,
  'windowStart' | 'windowEnd' | 'deliveredAt' | 'createdAt'
> & {
  windowStart: Date | string;
  windowEnd: Date | string;
  deliveredAt: Date | string | null;
  createdAt: Date | string;
};

export let spendAlertDeliveryCron = createCron(
  { name: 'ai-gateway/spend-alert/delivery/cron', cron: '* * * * *' },
  async () => {
    let gateway = getAiGateway();
    if (!gateway) return;

    let triggers = await gateway.spendAlert.pendingTriggers({ limit: batchSize });
    if (!triggers.length) return;

    await spendAlertDeliveryQueue.addManyWithOps(
      triggers.map(trigger => ({ data: { trigger }, opts: { id: trigger.id } }))
    );
  }
);

export let spendAlertDeliveryQueue = createQueue<{ trigger: QueuedTrigger }>({
  name: 'ai-gateway/spend-alert/delivery',
  workerOpts: { concurrency: 5 }
});

let markDelivered = async (trigger: QueuedTrigger, error?: string) => {
  if (error) {
    console.warn(`[ai-gateway] Spend alert trigger ${trigger.id} was not delivered: ${error}`);
  }

  await requireAiGateway().spendAlert.markDelivered({ triggerIds: [trigger.id], error });
};

let alreadyNotified = async (trigger: QueuedTrigger) =>
  !!(await db.organizationNotification.findFirst({
    where: {
      organization: { id: trigger.organization.ref },
      kind: triggeredKind,
      payload: { path: ['triggerId'], equals: trigger.id }
    },
    select: { oid: true }
  }));

export let deliverSpendAlertTrigger = async (trigger: QueuedTrigger) => {
  let instance = await db.instance.findFirst({
    where: { id: trigger.instance.ref, organization: { id: trigger.organization.ref } },
    include: { organization: true, project: true }
  });
  if (!instance)
    return { delivered: false as const, reason: 'The instance no longer exists.' };

  let recipientIds = await resolveAlertRecipientIds({
    organization: instance.organization,
    notifyAdmins: trigger.alert.notifyAdmins,
    memberIds: trigger.alert.memberRefs
  });
  if (!recipientIds.length) {
    return { delivered: false as const, reason: 'No organization member is left to notify.' };
  }

  let consumers = await aiGatewayConsumerService.findForRefs({
    instance,
    refs: [trigger.alert.consumerRef]
  });
  let consumer = consumers.get(trigger.alert.consumerRef);

  let notification = await notificationService.createNotification({
    organization: instance.organization,
    type: 'ai_gateway_spend_alert',
    onlyForMemberIds: recipientIds,
    input: buildSpendAlertNotification({
      triggerId: trigger.id,
      spendAlertId: trigger.alert.id,
      scope: trigger.alert.scope,
      instance,
      token: trigger.alert.token,
      consumer: consumer && { id: consumer.id, name: consumer.name },
      threshold: trigger.threshold,
      usedUsd: trigger.usedUsd,
      limitUsd: trigger.limitUsd,
      windowEnd: new Date(trigger.windowEnd),
      enforced: trigger.enforced,
      test: false
    })
  });

  return { delivered: true as const, instance, notification, recipientIds };
};

export let spendAlertDeliveryProcessor = spendAlertDeliveryQueue.process(
  async ({ trigger }) => {
    try {
      if (await alreadyNotified(trigger)) return await markDelivered(trigger);

      let result = await deliverSpendAlertTrigger(trigger);
      if (!result.delivered) return await markDelivered(trigger, result.reason);

      await markDelivered(trigger);
    } catch (error) {
      if (Date.now() - new Date(trigger.createdAt).getTime() < giveUpAfterMs) throw error;

      console.error(`[ai-gateway] Giving up on spend alert trigger ${trigger.id}`, error);
      await markDelivered(trigger, error instanceof Error ? error.message : String(error));
    }
  }
);

export let spendAlertDeliveryQueueProcessor = combineQueueProcessors([
  spendAlertDeliveryCron,
  spendAlertDeliveryProcessor
]);
