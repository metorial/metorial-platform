import type {
  DashboardInstanceAiGatewayAlertRecipientsListOutput,
  DashboardInstanceAiGatewayLimitAlertsListOutput
} from '@metorial/dashboard-sdk';
import { formatLimit, type GatewayLimit } from '../common/format';

export type GatewayLimitAlert =
  DashboardInstanceAiGatewayLimitAlertsListOutput['items'][number];

export type GatewayAlertRecipient =
  DashboardInstanceAiGatewayAlertRecipientsListOutput['items'][number];

export type LimitAlertStatus = GatewayLimitAlert['status'];

export type LimitAlertScope = GatewayLimitAlert['scope'];

export let limitAlertThresholdPresets = [50, 75, 90, 100];

export let defaultLimitAlertThresholds = [80, 100];

export let maxLimitAlertThresholds = 5;

export let maxLimitAlertMembers = 50;

export let isValidThreshold = (value: number | null | undefined): value is number =>
  typeof value == 'number' && Number.isInteger(value) && value >= 1 && value <= 100;

export let sortThresholds = (thresholds: number[]) =>
  [...new Set(thresholds.filter(isValidThreshold))].sort((a, b) => a - b);

export let toggleThreshold = (thresholds: number[], value: number) =>
  thresholds.includes(value)
    ? thresholds.filter(threshold => threshold != value)
    : sortThresholds([...thresholds, value]);

export let getThresholdsError = (thresholds: number[]) => {
  if (thresholds.length == 0) return 'Pick at least one threshold.';
  if (thresholds.length > maxLimitAlertThresholds) {
    return `At most ${maxLimitAlertThresholds} thresholds.`;
  }
  if (!thresholds.every(isValidThreshold))
    return 'Thresholds are whole numbers from 1 to 100.';
  return null;
};

export let getMembersError = (memberIds: string[]) =>
  memberIds.length > maxLimitAlertMembers ? `At most ${maxLimitAlertMembers} members.` : null;

export let formatAlertLimit = (
  limit: Pick<GatewayLimit, 'name' | 'metric' | 'amount' | 'interval'>
) => (limit.name ? `${limit.name} · ${formatLimit(limit)}` : formatLimit(limit));

export let formatAlertTarget = (
  alert: Pick<GatewayLimitAlert, 'scope' | 'token' | 'consumer'>
) => {
  if (alert.scope == 'token') return `Token · ${alert.token?.name ?? 'Deleted token'}`;
  if (alert.scope == 'consumer') {
    let consumer = alert.consumer;
    return `Consumer · ${consumer ? consumer.name || consumer.email : 'Deleted consumer'}`;
  }
  return 'Instance';
};

export let formatLastTrigger = (
  lastTrigger: GatewayLimitAlert['lastTrigger'],
  locale?: string
) => {
  if (!lastTrigger) return 'Never';
  if (!lastTrigger.deliveredAt) return `Pending · ${lastTrigger.threshold}%`;

  let date = new Date(lastTrigger.createdAt).toLocaleDateString(locale, {
    month: 'short',
    day: 'numeric'
  });

  return `${date} · ${lastTrigger.threshold}%`;
};

export let alertStatusLabels: Record<LimitAlertStatus, string> = {
  active: 'Active',
  disabled: 'Disabled',
  no_recipients: 'No Recipients'
};

export let summarizeRecipients = (
  alert: Pick<GatewayLimitAlert, 'recipients' | 'recipientCount'>,
  max = 3
) => {
  let labels = alert.recipients.map(member => member.name || member.email);
  let total = Math.max(alert.recipientCount, labels.length);

  return {
    labels: labels.slice(0, max),
    more: Math.max(0, total - Math.min(max, labels.length))
  };
};

export let getAlertRecipientLabel = (recipient: GatewayAlertRecipient) =>
  recipient.member ? recipient.member.name || recipient.member.email : 'Removed member';
