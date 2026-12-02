import type {
  DashboardInstanceAiGatewayConfigGetOutput,
  DashboardInstanceAiGatewayLimitAlertsListOutput,
  DashboardInstanceAiGatewayLimitAlertTriggersListOutput
} from '@metorial/dashboard-sdk';
import { formatLimit, type GatewayLimit } from '../common/format';

export type GatewayPlanLimit = DashboardInstanceAiGatewayConfigGetOutput['planLimits'][number];

export type GatewayLimitAlert =
  DashboardInstanceAiGatewayLimitAlertsListOutput['items'][number];

export type GatewayLimitAlertTrigger =
  DashboardInstanceAiGatewayLimitAlertTriggersListOutput['items'][number];

export let defaultWarnAt = 80;

export let keyLimitAlertThresholds = [100];

let minProjectionShare = 0.1;

let minBudgetSuggestion = 20;

let budgetIntervalOrder: GatewayLimit['interval'][] = ['1mo', '1d', '1h', '1m'];

let intervalNames: [number, string][] = [
  [60, 'minute'],
  [60 * 60, 'hour'],
  [24 * 60 * 60, 'day'],
  [7 * 24 * 60 * 60, 'week']
];

let planMetricLabels: Record<GatewayPlanLimit['metric'], string> = {
  requests: 'Requests',
  tokens: 'Tokens',
  metorial_spend_usd: 'Metorial-billed spend'
};

export type BudgetStatus = 'reached' | 'over_pace' | 'on_track';

export type BudgetProjection = {
  projected: number | null;
  reachedAt: Date | null;
};

let rank = <T>(list: T[], value: T) => {
  let index = list.indexOf(value);
  return index == -1 ? list.length : index;
};

export let findBudget = (instanceLimits: GatewayLimit[]) =>
  instanceLimits
    .filter(limit => limit.scope == 'instance' && limit.metric == 'spend_usd')
    .sort(
      (a, b) =>
        rank(budgetIntervalOrder, a.interval) - rank(budgetIntervalOrder, b.interval) ||
        (a.mode == b.mode ? 0 : a.mode == 'enforce' ? -1 : 1)
    )[0] ?? null;

export let projectSpend = (
  limit: Pick<GatewayLimit, 'amount' | 'used' | 'windowStart' | 'resetsAt'>,
  now: Date = new Date()
): BudgetProjection => {
  let none = { projected: null, reachedAt: null };
  if (limit.used === null || !limit.windowStart || !limit.resetsAt) return none;

  let start = new Date(limit.windowStart).getTime();
  let end = new Date(limit.resetsAt).getTime();
  let elapsed = now.getTime() - start;
  let total = end - start;
  if (total <= 0 || elapsed <= 0 || elapsed / total < minProjectionShare) return none;

  let projected = (limit.used * total) / elapsed;
  let willReach = limit.used > 0 && limit.used < limit.amount && projected > limit.amount;

  return {
    projected,
    reachedAt: willReach ? new Date(start + (elapsed * limit.amount) / limit.used) : null
  };
};

export let getBudgetStatus = (
  limit: Pick<GatewayLimit, 'amount' | 'used'>,
  projection: BudgetProjection
): BudgetStatus => {
  if (limit.used !== null && limit.used >= limit.amount) return 'reached';
  if (projection.reachedAt) return 'over_pace';
  return 'on_track';
};

export let getWarnAt = (alert: Pick<GatewayLimitAlert, 'thresholds'> | null | undefined) => {
  if (!alert) return null;

  let below = alert.thresholds.filter(threshold => threshold < 100);
  return below.length ? Math.min(...below) : null;
};

export let toBudgetThresholds = (warnAt: number) =>
  warnAt >= 100 ? [100] : [Math.max(1, Math.round(warnAt)), 100];

export let suggestBudget = (spend: number | null | undefined) => {
  let target = (spend ?? 0) * 1.2;
  if (target <= minBudgetSuggestion) return minBudgetSuggestion;

  let step = 10 ** Math.floor(Math.log10(target)) / 2;
  return Math.ceil(target / step) * step;
};

export let alertsByLimit = (alerts: GatewayLimitAlert[]) => {
  let map = new Map<string, GatewayLimitAlert[]>();
  for (let alert of alerts) {
    map.set(alert.limit.id, [...(map.get(alert.limit.id) ?? []), alert]);
  }
  return map;
};

export let describeLimitOwner = (
  limit: Pick<GatewayLimit, 'scope' | 'token' | 'consumer'>
) => {
  if (limit.scope == 'token') return limit.token?.name ?? 'Deleted token';
  if (limit.scope == 'consumer') {
    return limit.consumer ? limit.consumer.name || limit.consumer.email : 'Deleted consumer';
  }
  return null;
};

export let describeTrigger = (
  trigger: Pick<GatewayLimitAlertTrigger, 'threshold' | 'limitAlertId'>,
  alert: Pick<GatewayLimitAlert, 'scope' | 'token' | 'consumer' | 'limit'> | undefined,
  budgetId: string | null
) => {
  if (!alert) return `A deleted limit reached ${trigger.threshold}%`;
  if (alert.limit.id == budgetId) {
    return trigger.threshold >= 100
      ? 'Budget reached'
      : `Budget reached ${trigger.threshold}%`;
  }

  let owner = describeLimitOwner(alert);
  let what = owner ? `${owner} (${formatLimit(alert.limit)})` : formatLimit(alert.limit);
  return trigger.threshold >= 100
    ? `${what} reached its limit`
    : `${what} reached ${trigger.threshold}%`;
};

export let describeTriggerDelivery = (
  trigger: Pick<GatewayLimitAlertTrigger, 'deliveredAt' | 'deliveryError' | 'recipientCount'>
) => {
  if (trigger.deliveryError == 'no_recipients') return 'Nobody to email';
  if (trigger.deliveryError) return 'Not sent';
  if (!trigger.deliveredAt) return 'Sending';

  let count = trigger.recipientCount ?? 0;
  return count == 1 ? 'Emailed 1 person' : `Emailed ${count} people`;
};

export let formatIntervalSeconds = (seconds: number) => {
  let exact = intervalNames.find(([size]) => size == seconds);
  if (exact) return exact[1];

  let days = seconds / (24 * 60 * 60);
  if (days >= 28 && days <= 31) return 'month';
  if (Number.isInteger(days)) return `${days} days`;

  return `${seconds} seconds`;
};

export let formatPlanLimitLabel = (
  limit: Pick<GatewayPlanLimit, 'metric' | 'intervalSeconds'>
) => `${planMetricLabels[limit.metric]} per ${formatIntervalSeconds(limit.intervalSeconds)}`;
