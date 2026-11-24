import type { DashboardInstanceAiGatewaySpendAlertsListOutput } from '@metorial/dashboard-sdk';
import type { GatewayLimit } from '../common/format';

export type GatewaySpendAlert =
  DashboardInstanceAiGatewaySpendAlertsListOutput['items'][number];

export type SpendAlertScope = GatewaySpendAlert['scope'];

export let spendAlertThresholdPresets = [50, 75, 90, 100];

export let defaultSpendAlertThresholds = [75, 100];

export let maxSpendAlertThresholds = 5;

export let maxSpendAlertMembers = 50;

export let spendAlertScopes: { id: SpendAlertScope; label: string }[] = [
  { id: 'instance', label: 'Instance' },
  { id: 'token', label: 'Token' },
  { id: 'consumer', label: 'Consumer' }
];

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
  if (thresholds.length > maxSpendAlertThresholds) {
    return `At most ${maxSpendAlertThresholds} thresholds.`;
  }
  if (!thresholds.every(isValidThreshold))
    return 'Thresholds are whole numbers from 1 to 100.';
  return null;
};

export let getRecipientsError = (notifyAdmins: boolean, memberIds: string[]) => {
  if (!notifyAdmins && memberIds.length == 0) return 'Pick at least one recipient.';
  if (memberIds.length > maxSpendAlertMembers) {
    return `At most ${maxSpendAlertMembers} members.`;
  }
  return null;
};

export let getSpendLimits = <T extends Pick<GatewayLimit, 'metric'>>(
  limits: T[] | null | undefined
) => (limits ?? []).filter(limit => limit.metric == 'spend_usd');

export let formatSpendAlertTarget = (
  alert: Pick<GatewaySpendAlert, 'scope' | 'token' | 'consumer'>
) => {
  if (alert.scope == 'token') return `Token · ${alert.token?.name ?? 'Deleted token'}`;
  if (alert.scope == 'consumer') {
    let consumer = alert.consumer;
    return `Consumer · ${consumer ? consumer.name || consumer.email : 'Deleted consumer'}`;
  }
  return 'Instance spend limit';
};

export let formatLastTrigger = (
  lastTrigger: GatewaySpendAlert['lastTrigger'],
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

export let summarizeRecipients = (
  alert: Pick<GatewaySpendAlert, 'notifyAdmins' | 'members'>,
  max = 3
) => {
  let labels = [
    ...(alert.notifyAdmins ? ['All admins'] : []),
    ...alert.members.map(member => member.name || member.email)
  ];

  return { labels: labels.slice(0, max), more: Math.max(0, labels.length - max) };
};

export let countAlertsByLimit = (alerts: Pick<GatewaySpendAlert, 'scope' | 'limit'>[]) => {
  let counts = new Map<string, number>();
  for (let alert of alerts) {
    if (alert.scope != 'instance') continue;
    counts.set(alert.limit.id, (counts.get(alert.limit.id) ?? 0) + 1);
  }
  return counts;
};
