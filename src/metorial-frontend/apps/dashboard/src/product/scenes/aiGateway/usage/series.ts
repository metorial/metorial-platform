import { chartPalette, type ChartColor, type ChartSeries } from '@metorial/chart';
import type {
  DashboardInstanceAiGatewayUsageBreakdownOutput,
  DashboardInstanceAiGatewayUsageTimelineOutput
} from '@metorial/dashboard-sdk';
import type { GatewayInterval } from '../common/filter/range';
import {
  gatewayLogStatuses,
  gatewaySources,
  type GatewayLogStatus,
  type GatewaySource,
  type GatewayUsageFilter
} from '../common/filter/types';

let MINUTE = 60 * 1000;
let HOUR = 60 * MINUTE;
let DAY = 24 * HOUR;

export let gatewayOtherKey = 'other';

export let gatewayNoneKey = 'none';

export let gatewayPlaygroundTokenKey = 'playground';

export let gatewayIntervalMs: Record<GatewayInterval, number> = {
  '5m': 5 * MINUTE,
  '15m': 15 * MINUTE,
  '1h': HOUR,
  '6h': 6 * HOUR,
  '1d': DAY
};

let statusSeries: { id: GatewayLogStatus; name: string; color: ChartColor }[] = [
  { id: 'succeeded', name: 'Succeeded', color: 'blue' },
  { id: 'failed', name: 'Failed', color: 'red' },
  { id: 'rejected', name: 'Rejected', color: 'orange' },
  { id: 'cancelled', name: 'Cancelled', color: 'gray' }
];

export type GatewayTimeline = DashboardInstanceAiGatewayUsageTimelineOutput;

export type GatewayBucket = GatewayTimeline['buckets'][number];

export type GatewayBucketTotals = GatewayBucket['total'];

export type GatewayBreakdown = DashboardInstanceAiGatewayUsageBreakdownOutput;

export type GatewayUsageTotals = GatewayBreakdown['total'];

export type GatewayBreakdownRow = GatewayBreakdown['rows'][number];

export type GatewayBreakdownGroup = NonNullable<GatewayBreakdown['groupBy']>;

export type GatewayTimelineGroup = NonNullable<GatewayTimeline['groupBy']>;

export type GatewayTrafficMetric = 'requests' | 'spend' | 'tokens';

export type GatewayDeltaPolarity = 'higher' | 'lower' | 'neutral';

export type GatewayDelta = {
  change: number;
  mode: 'relative' | 'absolute';
  direction: 'up' | 'down' | 'flat';
  tone: 'good' | 'bad' | 'neutral';
};

let bucketEntries = (
  timeline: GatewayTimeline,
  value: (totals: GatewayBucketTotals) => number
) => timeline.buckets.map(bucket => ({ key: bucket.start, value: value(bucket.total) }));

export let trafficMetricValue = (
  totals: GatewayBucketTotals,
  metric: GatewayTrafficMetric
) => {
  if (metric == 'spend') return totals.costUsd;
  if (metric == 'tokens') return totals.inputTokens + totals.outputTokens;
  return totals.requests;
};

export let trafficSeries = (
  timeline: GatewayTimeline,
  metric: GatewayTrafficMetric
): ChartSeries[] => {
  if (metric == 'spend') {
    return [
      {
        id: 'provider',
        name: 'Billed by Your Providers',
        color: 'blue',
        entries: bucketEntries(timeline, t => Math.max(0, t.costUsd - t.metorialCostUsd))
      },
      {
        id: 'metorial',
        name: 'Billed by Metorial',
        color: 'purple',
        entries: bucketEntries(timeline, t => t.metorialCostUsd)
      }
    ];
  }

  if (metric == 'tokens') {
    return [
      {
        id: 'input',
        name: 'Input',
        color: 'blue',
        entries: bucketEntries(timeline, t => t.inputTokens)
      },
      {
        id: 'output',
        name: 'Output',
        color: 'purple',
        entries: bucketEntries(timeline, t => t.outputTokens)
      }
    ];
  }

  return statusSeries.map(series => ({
    ...series,
    entries: bucketEntries(timeline, t => t[series.id])
  }));
};

export let latencySeries = (timeline: GatewayTimeline): ChartSeries[] => [
  {
    id: 'avg',
    name: 'Average',
    color: 'blue',
    entries: timeline.buckets.map(b => ({ key: b.start, value: b.latencyMs.avg }))
  },
  {
    id: 'p50',
    name: 'Median',
    color: 'purple',
    style: 'dashed',
    entries: timeline.buckets.map(b => ({ key: b.start, value: b.latencyMs.p50 }))
  },
  {
    id: 'ttft',
    name: 'Time to First Token',
    color: 'cyan',
    entries: timeline.buckets.map(b => ({ key: b.start, value: b.timeToFirstTokenMs.avg }))
  }
];

export let describeGroupKey = (
  group: GatewayBreakdownGroup,
  key: string | null,
  label?: string | null
) => {
  if (key == gatewayOtherKey) return 'Other';

  if (key === null || key == gatewayNoneKey) {
    if (group == 'virtual_model') return 'Direct Model Calls';
    if (group == 'rule') return 'No Rule';
    if (group == 'consumer') return 'No Consumer';
    if (group == 'error_code') return 'No Error';
    return 'None';
  }

  return label || key;
};

export let splitSeries = (
  timeline: GatewayTimeline,
  metric: GatewayTrafficMetric
): ChartSeries[] => {
  let group = timeline.groupBy;

  return timeline.keys.map((entry, i) => ({
    id: entry.key,
    name: group ? describeGroupKey(group, entry.key, entry.label) : (entry.label ?? entry.key),
    color: entry.key == gatewayOtherKey ? 'gray' : chartPalette[i % chartPalette.length],
    entries: timeline.buckets.map(bucket => {
      let totals = bucket.series[entry.key];
      return { key: bucket.start, value: totals ? trafficMetricValue(totals, metric) : 0 };
    })
  }));
};

export let filterForGroupKey = (
  group: GatewayBreakdownGroup,
  key: string | null
): GatewayUsageFilter | null => {
  if (key === null || key == gatewayOtherKey || key == gatewayNoneKey) return null;

  switch (group) {
    case 'model':
      return { model: [key] };
    case 'provider':
      return { provider: [key] };
    case 'provider_connection':
      return { providerConnectionId: [key] };
    case 'token':
      return key == gatewayPlaygroundTokenKey
        ? { source: ['playground'] }
        : { tokenId: [key] };
    case 'consumer':
      return { consumerId: [key] };
    case 'virtual_model':
      return { virtualModelId: [key] };
    case 'rule':
      return { ruleId: [key] };
    case 'status':
      return gatewayLogStatuses.includes(key as GatewayLogStatus)
        ? { status: [key as GatewayLogStatus] }
        : null;
    case 'source':
      return gatewaySources.includes(key as GatewaySource)
        ? { source: [key as GatewaySource] }
        : null;
    case 'error_code':
      return null;
  }
};

export let mergeGatewayFilter = (
  base: GatewayUsageFilter,
  extra: GatewayUsageFilter | null | undefined
): GatewayUsageFilter => (extra ? { ...base, ...extra } : base);

export let errorRate = (totals: { requests: number; failed: number; rejected: number }) =>
  totals.requests ? (totals.failed + totals.rejected) / totals.requests : null;

export let totalTokens = (totals: { inputTokens: number; outputTokens: number }) =>
  totals.inputTokens + totals.outputTokens;

export let cacheReadShare = (totals: { inputTokens: number; cacheReadTokens: number }) =>
  totals.inputTokens ? totals.cacheReadTokens / totals.inputTokens : null;

export let getDelta = (
  current: number | null | undefined,
  previous: number | null | undefined,
  opts: { polarity?: GatewayDeltaPolarity; mode?: 'relative' | 'absolute' } = {}
): GatewayDelta | null => {
  let mode = opts.mode ?? 'relative';
  let polarity = opts.polarity ?? 'neutral';

  if (current === null || current === undefined) return null;
  if (previous === null || previous === undefined) return null;
  if (mode == 'relative' && previous == 0) return null;

  let change = mode == 'relative' ? (current - previous) / previous : current - previous;
  let threshold = mode == 'relative' ? 0.005 : 0.0005;

  if (Math.abs(change) < threshold) {
    return { change: 0, mode, direction: 'flat', tone: 'neutral' };
  }

  let direction = change > 0 ? ('up' as const) : ('down' as const);
  let tone: GatewayDelta['tone'] =
    polarity == 'neutral'
      ? 'neutral'
      : (polarity == 'higher') == (direction == 'up')
        ? 'good'
        : 'bad';

  return { change, mode, direction, tone };
};

export let formatDelta = (delta: GatewayDelta) => {
  let arrow = delta.direction == 'up' ? '↑' : delta.direction == 'down' ? '↓' : '';
  let magnitude = Math.abs(delta.change) * 100;
  let rounded = magnitude >= 10 ? Math.round(magnitude) : Math.round(magnitude * 10) / 10;
  let amount = delta.mode == 'relative' ? `${rounded}%` : `${rounded} pt`;

  return delta.direction == 'flat' ? 'No change' : `${arrow} ${amount}`;
};

export let describeRequestRate = (requests: number, range: { from: Date; to: Date }) => {
  let span = Math.max(range.to.getTime() - range.from.getTime(), HOUR);
  if (span <= 2 * DAY) return { value: requests / (span / HOUR), unit: 'hour' as const };
  return { value: requests / (span / DAY), unit: 'day' as const };
};
