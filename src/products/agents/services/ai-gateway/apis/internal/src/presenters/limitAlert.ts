import type {
  Instance,
  InstanceAlertRecipient,
  Limit,
  LimitAlert,
  LimitAlertRecipient,
  LimitAlertTrigger,
  Organization,
  Project
} from '@mtsrc/ai-gateway-db';
import type { LimitUsage } from '@mtsrc/ai-gateway-module-limits';
import { limitIntervalFromDb } from '@mtsrc/ai-gateway-spec';
import { limitPresenter } from './limits';
import { rulesetOwnerScope, type RulesetWithOwner } from './ruleset';

type LimitWithOwner = Limit & { ruleset: RulesetWithOwner };

export let limitAlertTriggerPresenter = (
  trigger: LimitAlertTrigger & { alert?: LimitAlert }
) => ({
  object: 'ai_gateway#limit_alert_trigger',

  id: trigger.id,
  alertId: trigger.alert?.id ?? null,
  metric: trigger.metric,
  threshold: trigger.threshold,
  used: trigger.used,
  amount: trigger.amount,
  enforced: trigger.enforced,
  windowStart: trigger.windowStart,
  windowEnd: trigger.windowEnd,
  notified: trigger.notified,
  deliveredAt: trigger.deliveredAt,
  deliveryError: trigger.deliveryError,
  recipientCount: trigger.recipientCount,
  createdAt: trigger.createdAt
});

export let limitAlertPresenter = (
  alert: LimitAlert & {
    limit: LimitWithOwner;
    _count: { recipients: number };
    recipients: { memberRef: string }[];
    triggers: LimitAlertTrigger[];
  },
  usage: LimitUsage | null
) => ({
  object: 'ai_gateway#limit_alert',

  id: alert.id,
  name: alert.name,
  scope: rulesetOwnerScope(alert.limit.ruleset),
  limitId: alert.limit.id,
  limit: limitPresenter(alert.limit, usage),

  thresholds: alert.thresholds,
  enabled: alert.enabled,
  recipientCount: alert._count.recipients,
  memberRefs: alert.recipients.map(recipient => recipient.memberRef),

  lastTrigger: alert.triggers[0]
    ? limitAlertTriggerPresenter({ ...alert.triggers[0], alert })
    : null,

  createdByRef: alert.createdByRef,
  createdAt: alert.createdAt,
  updatedAt: alert.updatedAt
});

export let limitAlertRecipientPresenter = (
  recipient: LimitAlertRecipient & { alert: LimitAlert }
) => ({
  object: 'ai_gateway#limit_alert_recipient',

  id: recipient.id,
  alertId: recipient.alert.id,
  memberRef: recipient.memberRef,

  createdByRef: recipient.createdByRef,
  createdAt: recipient.createdAt
});

export let instanceAlertRecipientPresenter = (recipient: InstanceAlertRecipient) => ({
  object: 'ai_gateway#instance_alert_recipient',

  id: recipient.id,
  memberRef: recipient.memberRef,

  createdByRef: recipient.createdByRef,
  createdAt: recipient.createdAt
});

export let pendingLimitAlertTriggerPresenter = (
  trigger: LimitAlertTrigger & {
    alert: LimitAlert & {
      limit: LimitWithOwner;
      recipients: { memberRef: string }[];
      instance: Instance & {
        organization: Organization;
        project: Project;
        alertRecipients: { memberRef: string }[];
      };
    };
  }
) => ({
  ...limitAlertTriggerPresenter(trigger),

  alert: {
    id: trigger.alert.id,
    name: trigger.alert.name,
    scope: rulesetOwnerScope(trigger.alert.limit.ruleset),
    memberRefs: trigger.alert.recipients.map(recipient => recipient.memberRef),
    instanceMemberRefs: trigger.alert.instance.alertRecipients.map(
      recipient => recipient.memberRef
    )
  },

  limit: {
    id: trigger.alert.limit.id,
    name: trigger.alert.limit.name,
    metric: trigger.alert.limit.metric,
    interval: limitIntervalFromDb[trigger.alert.limit.interval],
    mode: trigger.alert.limit.mode,
    ruleset: {
      id: trigger.alert.limit.ruleset.id,
      name: trigger.alert.limit.ruleset.name
    },
    token: trigger.alert.limit.ruleset.ownerToken
      ? {
          id: trigger.alert.limit.ruleset.ownerToken.id,
          name: trigger.alert.limit.ruleset.ownerToken.name
        }
      : null,
    consumerRef: trigger.alert.limit.ruleset.ownerConsumer?.ref ?? null
  },

  organization: {
    id: trigger.alert.instance.organization.id,
    ref: trigger.alert.instance.organization.ref
  },
  instance: {
    id: trigger.alert.instance.id,
    ref: trigger.alert.instance.ref,
    name: trigger.alert.instance.name,
    projectId: trigger.alert.instance.project.id
  }
});
