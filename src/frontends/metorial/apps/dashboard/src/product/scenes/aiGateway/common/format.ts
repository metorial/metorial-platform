import {
  formatCurrency,
  formatDuration,
  formatNumber,
  formatPercent as formatChartPercent
} from '@metorial/chart';
import type { DashboardInstanceAiGatewayLimitsListOutput } from '@metorial/dashboard-sdk';

let missing = '—';

let tokenUnits = [
  { suffix: 'B', size: 1_000_000_000 },
  { suffix: 'M', size: 1_000_000 },
  { suffix: 'k', size: 1_000 }
];

let intervalNouns = { '1m': 'minute', '1h': 'hour', '1d': 'day', '1mo': 'month' } as const;

let metricLabels = {
  requests: 'Requests',
  tokens: 'Tokens',
  spend_usd: 'Spend (USD)'
} as const;

export type GatewayLimit = DashboardInstanceAiGatewayLimitsListOutput['items'][number];

export type GatewayLimitMetric = GatewayLimit['metric'];

export type GatewayLimitInterval = GatewayLimit['interval'];

export type GatewayLimitMode = GatewayLimit['mode'];

type Maybe<T> = T | null | undefined;

let isNumber = (value: Maybe<number>): value is number =>
  typeof value == 'number' && Number.isFinite(value);

export let formatUsd = (value: Maybe<number>) => {
  if (!isNumber(value)) return missing;

  let belowACent = value != 0 && Math.abs(value) < 0.01;
  return formatCurrency(value, { precision: belowACent ? 5 : 2 });
};

export let formatUsdWhole = (value: Maybe<number>) => {
  if (!isNumber(value)) return missing;
  return Number.isInteger(value) ? formatCurrency(value, { precision: 0 }) : formatUsd(value);
};

let trimDecimal = (value: number) => {
  let rounded = value >= 100 ? Math.round(value) : Math.round(value * 10) / 10;
  return String(rounded);
};

export let formatTokens = (value: Maybe<number>) => {
  if (!isNumber(value)) return missing;

  let sign = value < 0 ? '-' : '';
  let absolute = Math.abs(value);

  for (let [index, unit] of tokenUnits.entries()) {
    if (absolute < unit.size) continue;

    let scaled = trimDecimal(absolute / unit.size);
    let larger = tokenUnits[index - 1];
    if (larger && Number(scaled) * unit.size >= larger.size) {
      return `${sign}${trimDecimal(absolute / larger.size)}${larger.suffix}`;
    }

    return `${sign}${scaled}${unit.suffix}`;
  }

  if (Math.round(absolute) >= 1000) return `${sign}1k`;
  return `${sign}${Math.round(absolute)}`;
};

export let formatContext = formatTokens;

export let formatPricePerMillion = (
  usdPerMillionTokens: Maybe<number>,
  opts: { withUnit?: boolean } = {}
) => {
  if (!isNumber(usdPerMillionTokens)) return missing;

  let amount = new Intl.NumberFormat('en', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 4
  }).format(usdPerMillionTokens);

  return opts.withUnit ? `${amount} / 1M` : amount;
};

export let formatDurationMs = (ms: Maybe<number>) => {
  if (!isNumber(ms)) return missing;

  let absolute = Math.abs(ms);
  let sign = ms < 0 ? '-' : '';

  if (absolute < 1000) return `${sign}${Math.round(absolute)}ms`;
  if (absolute < 10_000) return `${sign}${(absolute / 1000).toFixed(2)}s`;
  if (absolute < 60_000) return `${sign}${(absolute / 1000).toFixed(1)}s`;

  return formatDuration(ms);
};

export let formatPercent = (ratio: Maybe<number>, opts: { precision?: number } = {}) => {
  if (!isNumber(ratio)) return missing;
  return formatChartPercent(ratio, { precision: opts.precision ?? 1 });
};

export let formatCount = (value: Maybe<number>, opts: { compact?: boolean } = {}) => {
  if (!isNumber(value)) return missing;
  return formatNumber(value, { precision: 0, compact: opts.compact });
};

export let formatLimitMetric = (metric: GatewayLimitMetric) => metricLabels[metric];

export let formatLimitInterval = (interval: GatewayLimitInterval) => intervalNouns[interval];

export let formatLimitValue = (metric: GatewayLimitMetric, value: Maybe<number>) => {
  if (!isNumber(value)) return missing;
  if (metric == 'spend_usd') return formatUsdWhole(value);
  if (metric == 'tokens') return formatTokens(value);
  return formatCount(value);
};

export let formatLimit = (limit: Pick<GatewayLimit, 'metric' | 'amount' | 'interval'>) => {
  let amount = formatLimitValue(limit.metric, limit.amount);
  let per = formatLimitInterval(limit.interval);

  if (limit.metric == 'spend_usd') return `${amount} / ${per}`;

  let noun = limit.metric == 'tokens' ? 'token' : 'request';
  return `${amount} ${limit.amount == 1 ? noun : `${noun}s`} / ${per}`;
};
