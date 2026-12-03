import { createCron } from '@metorial/cron';
import { db } from '@metorial/db';
import { notificationService } from '@metorial/module-organization';
import { combineQueueProcessors, createQueue } from '@metorial/queue';
import {
  getAiGateway,
  requireAiGateway,
  type AiGatewayPendingLimitAlertTrigger
} from '../lib/client';
import { resolveRecipientIds } from '../lib/alertMembers';
import { buildLimitAlertNotification } from '../lib/limitAlertNotification';
import { aiGatewayConsumerService } from '../services/aiGatewayConsumer';

let batchSize = 500;
let giveUpAfterMs = 24 * 60 * 60 * 1000;

export let noRecipientsError = 'no_recipients';

type QueuedTrigger = Omit<
  AiGatewayPendingLimitAlertTrigger,
  'windowStart' | 'windowEnd' | 'deliveredAt' | 'createdAt'
> & {
  windowStart: Date | string;
  windowEnd: Date | string;
  deliveredAt: Date | string | null;
  createdAt: Date | string;
};

export let limitAlertDeliveryCron = createCron(
  { name: 'ai-gateway/limit-alert/delivery/cron', cron: '* * * * *' },
  async () => {
    let gateway = getAiGateway();
    if (!gateway) return;

    let triggers = await gateway.limitAlertTrigger.pending({ limit: batchSize });
    if (!triggers.length) return;

    await limitAlertDeliveryQueue.addManyWithOps(
      triggers.map(trigger => ({ data: { trigger }, opts: { id: trigger.id } }))
    );
  }
);

export let limitAlertDeliveryQueue = createQueue<{ trigger: QueuedTrigger }>({
  name: 'ai-gateway/limit-alert/delivery',
  workerOpts: { concurrency: 5 }
});

let markDelivered = async (
  trigger: QueuedTrigger,
  result: { error?: string; recipientCount?: number } = {}
) => {
  if (result.error) {
    console.warn(
      `[ai-gateway] Limit alert trigger ${trigger.id} was not delivered: ${result.error}`
    );
  }

  await requireAiGateway().limitAlertTrigger.markDelivered({
    triggerIds: [trigger.id],
    error: result.error,
    recipientCount: result.recipientCount
  });
};

export let deliverLimitAlertTrigger = async (trigger: QueuedTrigger) => {
  let instance = await db.instance.findFirst({
    where: { id: trigger.instance.ref, organization: { id: trigger.organization.ref } },
    include: { organization: true, project: true }
  });
  if (!instance) {
    return { delivered: false as const, reason: 'The instance no longer exists.' };
  }

  let recipientIds = await resolveRecipientIds({
    organization: instance.organization,
    memberIds: [...trigger.alert.memberRefs, ...trigger.alert.instanceMemberRefs]
  });
  if (!recipientIds.length) {
    return { delivered: false as const, reason: noRecipientsError };
  }

  let consumers = await aiGatewayConsumerService.findForRefs({
    instance,
    refs: [trigger.limit.consumerRef]
  });
  let consumer = consumers.get(trigger.limit.consumerRef);

  let notification = await notificationService.createNotification({
    organization: instance.organization,
    type: 'ai_gateway_limit_alert',
    onlyForMemberIds: recipientIds,
    dedupeKey: trigger.id,
    input: buildLimitAlertNotification({
      triggerId: trigger.id,
      limitAlertId: trigger.alert.id,
      limitId: trigger.limit.id,
      limitName: trigger.limit.name,
      scope: trigger.alert.scope,
      rulesetName: trigger.limit.ruleset?.name ?? null,
      instance,
      token: trigger.limit.token,
      consumer: consumer && { id: consumer.id, name: consumer.name },
      metric: trigger.metric,
      threshold: trigger.threshold,
      used: trigger.used,
      amount: trigger.amount,
      windowEnd: new Date(trigger.windowEnd),
      enforced: trigger.enforced,
      test: false
    })
  });

  return { delivered: true as const, instance, notification, recipientIds };
};

export let limitAlertDeliveryProcessor = limitAlertDeliveryQueue.process(
  async ({ trigger }) => {
    try {
      let result = await deliverLimitAlertTrigger(trigger);

      if (!result.delivered) {
        return await markDelivered(trigger, { error: result.reason, recipientCount: 0 });
      }

      await markDelivered(trigger, { recipientCount: result.recipientIds.length });
    } catch (error) {
      if (Date.now() - new Date(trigger.createdAt).getTime() < giveUpAfterMs) throw error;

      console.error(`[ai-gateway] Giving up on limit alert trigger ${trigger.id}`, error);
      await markDelivered(trigger, {
        error: error instanceof Error ? error.message : String(error),
        recipientCount: 0
      });
    }
  }
);

export let limitAlertDeliveryQueueProcessor = combineQueueProcessors([
  limitAlertDeliveryCron,
  limitAlertDeliveryProcessor
]);
