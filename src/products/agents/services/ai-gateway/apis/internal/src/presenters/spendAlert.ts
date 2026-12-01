import type {
  Consumer,
  GatewayToken,
  Instance,
  Organization,
  Project,
  SpendAlert,
  SpendAlertTrigger
} from '@mtsrc/ai-gateway-db';
import type { LimitUsage } from '@mtsrc/ai-gateway-module-limits';
import { limitUsagePresenter } from './limits';

let spendAlertTriggerSummaryPresenter = (trigger: SpendAlertTrigger) => ({
  object: 'ai_gateway#spend_alert_trigger',

  id: trigger.id,
  threshold: trigger.threshold,
  usedUsd: trigger.usedUsd,
  limitUsd: trigger.limitUsd,
  enforced: trigger.enforced,
  windowStart: trigger.windowStart,
  windowEnd: trigger.windowEnd,
  deliveredAt: trigger.deliveredAt,
  createdAt: trigger.createdAt
});

export let spendAlertPresenter = (
  spendAlert: SpendAlert & {
    token: GatewayToken | null;
    consumer: Consumer | null;
    triggers: SpendAlertTrigger[];
  },
  usage: LimitUsage | null
) => ({
  object: 'ai_gateway#spend_alert',

  id: spendAlert.id,
  scope: spendAlert.scope,
  limitId: spendAlert.limitId,
  token: spendAlert.token ? { id: spendAlert.token.id, name: spendAlert.token.name } : null,
  consumerRef: spendAlert.consumer?.ref ?? null,

  limit: usage && limitUsagePresenter(usage),

  thresholds: spendAlert.thresholds,
  notifyAdmins: spendAlert.notifyAdmins,
  memberRefs: spendAlert.memberRefs,
  enabled: spendAlert.enabled,

  lastTrigger: spendAlert.triggers[0]
    ? spendAlertTriggerSummaryPresenter(spendAlert.triggers[0])
    : null,

  createdAt: spendAlert.createdAt,
  updatedAt: spendAlert.updatedAt
});

export let pendingSpendAlertTriggerPresenter = (
  trigger: SpendAlertTrigger & {
    alert: SpendAlert & {
      token: GatewayToken | null;
      consumer: Consumer | null;
      instance: Instance & { organization: Organization; project: Project };
    };
  }
) => ({
  ...spendAlertTriggerSummaryPresenter(trigger),

  alert: {
    id: trigger.alert.id,
    scope: trigger.alert.scope,
    limitId: trigger.alert.limitId,
    token: trigger.alert.token
      ? { id: trigger.alert.token.id, name: trigger.alert.token.name }
      : null,
    consumerRef: trigger.alert.consumer?.ref ?? null,
    notifyAdmins: trigger.alert.notifyAdmins,
    memberRefs: trigger.alert.memberRefs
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
