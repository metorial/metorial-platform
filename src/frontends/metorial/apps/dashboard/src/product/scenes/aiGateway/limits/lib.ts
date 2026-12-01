import type { DashboardInstanceAiGatewayConfigGetOutput } from '@metorial/dashboard-sdk';
import type { GatewayLimit } from '../common/format';
import { getUsageRatio } from '../common/limitUsageBar';

export type GatewayPlanLimit = DashboardInstanceAiGatewayConfigGetOutput['planLimits'][number];

export let forecastThreshold = 0.75;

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

export type SpendForecast = {
  ratio: number;
  reached: boolean;
  reachedAt: Date | null;
};

export let getSpendForecast = (
  limit: Pick<
    GatewayLimit,
    'metric' | 'mode' | 'amount' | 'used' | 'windowStart' | 'resetsAt'
  >,
  now: Date = new Date()
): SpendForecast | null => {
  if (limit.metric != 'spend_usd' || limit.mode != 'enforce' || limit.used === null)
    return null;

  let ratio = getUsageRatio(limit.used, limit.amount);
  if (ratio < forecastThreshold) return null;
  if (ratio >= 1) return { ratio, reached: true, reachedAt: null };

  let start = limit.windowStart ? new Date(limit.windowStart).getTime() : NaN;
  let elapsed = now.getTime() - start;
  if (!Number.isFinite(elapsed) || elapsed <= 0 || limit.used <= 0) {
    return { ratio, reached: false, reachedAt: null };
  }

  let projected = start + elapsed * (limit.amount / limit.used);
  let resetsAt = limit.resetsAt ? new Date(limit.resetsAt).getTime() : Infinity;

  return {
    ratio,
    reached: false,
    reachedAt: projected < resetsAt ? new Date(projected) : null
  };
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
