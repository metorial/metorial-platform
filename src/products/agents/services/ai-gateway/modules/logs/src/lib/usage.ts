import { badRequestError, ServiceError } from '@lowerdeck/error';
import {
  maxUsageRangeDays,
  metorialProviderSlug,
  platformConnectionKey,
  type UsageFilter,
  type UsageGroupBy,
  type UsageOrderBy
} from '@mtsrc/ai-gateway-spec';

let minuteMs = 60 * 1000;
let hourMs = 60 * minuteMs;
let dayMs = 24 * hourMs;

export let usageIntervals = {
  '5m': 5 * minuteMs,
  '15m': 15 * minuteMs,
  '1h': hourMs,
  '6h': 6 * hourMs,
  '1d': 24 * hourMs
} as const;

export type UsageInterval = keyof typeof usageIntervals;

export let usageIntervalSlugs = Object.keys(usageIntervals) as UsageInterval[];

let targetBuckets = 500;
let maxBuckets = 1500;

// Sixteen buckets per decade of milliseconds: a bucket's geometric midpoint is within about 8% of
// every value in it, which is plenty for dashboard percentiles.
let latencyBucketsPerDecade = 16;

export let timelineSeriesLimit = 8;
export let otherSeriesKey = 'other';
export let noneSeriesKey = 'none';
export let playgroundTokenKey = 'playground';

export type UsageRange = {
  from: Date;
  to: Date;
  interval: UsageInterval;
  intervalMs: number;
};

export type UsageRow = {
  key: string | null;

  requests: number;
  succeeded: number;
  failed: number;
  rejected: number;
  cancelled: number;

  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  reasoningTokens: number;

  costUsd: number;
  metorialCostUsd: number;
  customerCostUsd: number;
  decisionCostUsd: number;

  cacheHits: number;
  savedUsd: number;
  servedInputTokens: number;
  servedOutputTokens: number;
  guardrailBlocked: number;
  guardrailFlagged: number;

  latencyMs: { p50: number | null; p95: number | null; avg: number | null };
  ttftMs: { p50: number | null; avg: number | null };
};

export type UsageRowLite = {
  requests: number;
  succeeded: number;
  failed: number;
  rejected: number;
  cancelled: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  metorialCostUsd: number;
};

type Counters = Omit<UsageRow, 'key' | 'latencyMs' | 'ttftMs'> & {
  latencySumMs: number;
  ttftSumMs: number;
  ttftCount: number;
};

type BucketCount = { bucket: number; count: number };

export type UsageGroupDocument = Omit<Counters, 'ttftSumMs' | 'ttftCount'> & {
  _id: string | null;
  latencyBuckets: BucketCount[];
};

export type UsageTtftDocument = {
  _id: string | null;
  ttftCount: number;
  ttftSumMs: number;
  ttftBuckets: BucketCount[];
};

export type UsageTimelineDocument = UsageRowLite & {
  _id: { start: number; key: string | null };
};

export type UsageTimelineLatencyDocument = {
  _id: number;
  requests: number;
  latencySumMs: number;
  latencyBuckets: BucketCount[];
  ttftCount: number;
  ttftSumMs: number;
};

let counterKeys = [
  'requests',
  'succeeded',
  'failed',
  'rejected',
  'cancelled',
  'inputTokens',
  'outputTokens',
  'cacheReadTokens',
  'cacheWriteTokens',
  'reasoningTokens',
  'costUsd',
  'metorialCostUsd',
  'customerCostUsd',
  'decisionCostUsd',
  'cacheHits',
  'savedUsd',
  'servedInputTokens',
  'servedOutputTokens',
  'guardrailBlocked',
  'guardrailFlagged',
  'latencySumMs',
  'ttftSumMs',
  'ttftCount'
] as const satisfies (keyof Counters)[];

let liteKeys = [
  'requests',
  'succeeded',
  'failed',
  'rejected',
  'cancelled',
  'inputTokens',
  'outputTokens',
  'costUsd',
  'metorialCostUsd'
] as const satisfies (keyof UsageRowLite)[];

// Buckets are fixed-width and aligned to the Unix epoch, so `1d` buckets are UTC days.
export let resolveUsageRange = (d: {
  from: Date;
  to: Date;
  interval?: UsageInterval;
}): UsageRange => {
  let rangeMs = d.to.getTime() - d.from.getTime();
  if (!(rangeMs > 0)) {
    throw new ServiceError(badRequestError({ message: '`to` must be after `from`.' }));
  }

  let interval =
    d.interval ??
    usageIntervalSlugs.find(slug => rangeMs / usageIntervals[slug] <= targetBuckets) ??
    '1d';
  let intervalMs = usageIntervals[interval];

  let from = new Date(Math.floor(d.from.getTime() / intervalMs) * intervalMs);
  if (Math.ceil((d.to.getTime() - from.getTime()) / intervalMs) > maxBuckets) {
    throw new ServiceError(
      badRequestError({
        message: `The range spans more than ${maxBuckets} ${interval} buckets; pick a larger interval.`
      })
    );
  }

  return { from, to: d.to, interval, intervalMs };
};

// Logs older than the retention no longer exist, so the range never reaches further back.
export let clampUsageFilter = <F extends UsageFilter>(
  filter: F,
  d: { retentionDays: number }
): F => {
  if (!(filter.to.getTime() > filter.from.getTime())) {
    throw new ServiceError(badRequestError({ message: '`to` must be after `from`.' }));
  }

  let maxDays = Math.min(d.retentionDays, maxUsageRangeDays);
  let earliest = filter.to.getTime() - maxDays * dayMs;

  return filter.from.getTime() < earliest ? { ...filter, from: new Date(earliest) } : filter;
};

export let previousUsageFilter = <F extends UsageFilter>(filter: F): F => {
  let lengthMs = filter.to.getTime() - filter.from.getTime();

  return {
    ...filter,
    from: new Date(filter.from.getTime() - lengthMs),
    to: new Date(filter.from.getTime())
  };
};

let sumIf = (condition: unknown, value: unknown = 1) => ({
  $sum: { $cond: [condition, value, 0] }
});

let orZero = (path: string) => ({ $ifNull: [path, 0] });

let isPlatformRoute = { $eq: ['$route.connectionOwner', 'platform'] };

// Keys of logs without the grouped field (a rejected request has no model) are `null`.
export let usageGroupKey = (groupBy: UsageGroupBy | undefined): unknown => {
  let key = (expression: unknown) => ({ $ifNull: [expression, null] });

  switch (groupBy) {
    case undefined:
      return null;
    case 'model':
      return key('$model.slug');
    case 'provider':
      return key({ $cond: [isPlatformRoute, metorialProviderSlug, '$route.providerSlug'] });
    case 'provider_connection':
      return key({ $cond: [isPlatformRoute, platformConnectionKey, '$route.connectionId'] });
    case 'token':
      return key({
        $cond: [{ $eq: ['$source', 'playground'] }, playgroundTokenKey, '$tokenId']
      });
    case 'consumer':
      return key('$consumerRef');
    case 'virtual_model':
      return key('$virtualModel.id');
    case 'rule':
      return key({ $concat: ['$virtualModel.id', ':', '$virtualModel.ruleId'] });
    case 'status':
      return key('$status');
    case 'error_code':
      return key('$error.code');
    case 'source':
      return key({ $ifNull: ['$source', 'api'] });
  }
};

// DocumentDB has neither `$percentile` nor `$dateTrunc`, so percentiles come from log-scale bucket
// counts and time buckets from epoch arithmetic.
let latencyBucketOf = (path: string) => ({
  $floor: {
    $multiply: [{ $log10: { $add: [{ $max: [path, 0] }, 1] } }, latencyBucketsPerDecade]
  }
});

let bucketMidpointMs = (bucket: number) =>
  Math.max(0, 10 ** ((bucket + 0.5) / latencyBucketsPerDecade) - 1);

export let percentileOf = (buckets: BucketCount[], percentile: number) => {
  let total = buckets.reduce((sum, bucket) => sum + bucket.count, 0);
  if (!total) return null;

  let rank = Math.ceil(total * percentile);
  let seen = 0;

  for (let bucket of [...buckets].sort((a, b) => a.bucket - b.bucket)) {
    seen += bucket.count;
    if (seen >= rank) return Math.round(bucketMidpointMs(bucket.bucket));
  }

  return null;
};

let counterAccumulators = {
  requests: { $sum: 1 },
  succeeded: sumIf({ $eq: ['$status', 'succeeded'] }),
  failed: sumIf({ $eq: ['$status', 'failed'] }),
  rejected: sumIf({ $eq: ['$status', 'rejected'] }),
  cancelled: sumIf({ $eq: ['$status', 'cancelled'] }),

  inputTokens: { $sum: orZero('$usage.input.total') },
  outputTokens: { $sum: orZero('$usage.output.total') },
  cacheReadTokens: { $sum: orZero('$usage.input.cacheRead') },
  cacheWriteTokens: { $sum: orZero('$usage.input.cacheWrite.total') },
  reasoningTokens: { $sum: orZero('$usage.output.reasoning') },

  costUsd: { $sum: orZero('$cost.totalUsd') },
  metorialCostUsd: { $sum: orZero('$cost.metorialUsd') },
  customerCostUsd: { $sum: orZero('$cost.customerUsd') },
  decisionCostUsd: { $sum: orZero('$cost.decisionUsd') },

  cacheHits: sumIf({ $eq: ['$cache.hit', true] }),
  savedUsd: { $sum: orZero('$cache.savedUsd') },
  servedInputTokens: { $sum: orZero('$cache.servedUsage.input.total') },
  servedOutputTokens: { $sum: orZero('$cache.servedUsage.output.total') },
  guardrailBlocked: sumIf({ $eq: ['$guardrails.blocked', true] }),
  guardrailFlagged: sumIf({
    $in: ['flag', { $ifNull: ['$guardrails.matches.action', []] }]
  }),

  latencySumMs: { $sum: orZero('$timing.totalMs') }
};

let resumAccumulators = Object.fromEntries(
  Object.keys(counterAccumulators).map(key => [key, { $sum: `$${key}` }])
);

export let usageGroupStages = (groupBy: UsageGroupBy | undefined) => [
  {
    $group: {
      _id: { key: usageGroupKey(groupBy), bucket: latencyBucketOf('$timing.totalMs') },
      ...counterAccumulators
    }
  },
  {
    $group: {
      _id: '$_id.key',
      ...resumAccumulators,
      latencyBuckets: { $push: { bucket: '$_id.bucket', count: '$requests' } }
    }
  }
];

export let usageTtftStages = (groupBy: UsageGroupBy | undefined) => [
  { $match: { 'timing.timeToFirstTokenMs': { $gte: 0 } } },
  {
    $group: {
      _id: {
        key: usageGroupKey(groupBy),
        bucket: latencyBucketOf('$timing.timeToFirstTokenMs')
      },
      count: { $sum: 1 },
      sumMs: { $sum: '$timing.timeToFirstTokenMs' }
    }
  },
  {
    $group: {
      _id: '$_id.key',
      ttftCount: { $sum: '$count' },
      ttftSumMs: { $sum: '$sumMs' },
      ttftBuckets: { $push: { bucket: '$_id.bucket', count: '$count' } }
    }
  }
];

let emptyCounters = (): Counters =>
  Object.fromEntries(counterKeys.map(key => [key, 0])) as Counters;

type Group = {
  key: string | null;
  counters: Counters;
  latency: BucketCount[];
  ttft: BucketCount[];
};

let mergeBuckets = (target: BucketCount[], source: BucketCount[]) => {
  for (let entry of source) {
    let existing = target.find(bucket => bucket.bucket == entry.bucket);
    if (existing) existing.count += entry.count;
    else target.push({ ...entry });
  }
};

let mergeGroups = (key: string | null, groups: Group[]): Group => {
  let merged: Group = { key, counters: emptyCounters(), latency: [], ttft: [] };

  for (let group of groups) {
    for (let counter of counterKeys) merged.counters[counter] += group.counters[counter];
    mergeBuckets(merged.latency, group.latency);
    mergeBuckets(merged.ttft, group.ttft);
  }

  return merged;
};

let toRow = (group: Group): UsageRow => {
  let { latencySumMs, ttftSumMs, ttftCount, ...counters } = group.counters;

  return {
    key: group.key,
    ...counters,
    latencyMs: {
      p50: percentileOf(group.latency, 0.5),
      p95: percentileOf(group.latency, 0.95),
      avg: counters.requests ? Math.round(latencySumMs / counters.requests) : null
    },
    ttftMs: {
      p50: percentileOf(group.ttft, 0.5),
      avg: ttftCount ? Math.round(ttftSumMs / ttftCount) : null
    }
  };
};

let orderValue = (group: Group, orderBy: UsageOrderBy) =>
  orderBy == 'requests'
    ? group.counters.requests
    : orderBy == 'tokens'
      ? group.counters.inputTokens + group.counters.outputTokens
      : group.counters.costUsd;

export let buildUsageBreakdown = (d: {
  groups: UsageGroupDocument[];
  ttft: UsageTtftDocument[];
  orderBy: UsageOrderBy;
  limit: number;
}) => {
  let ttftByKey = new Map(d.ttft.map(entry => [entry._id ?? null, entry]));

  let groups: Group[] = d.groups.map(document => {
    let { _id, latencyBuckets, ...counters } = document;
    let ttft = ttftByKey.get(_id ?? null);

    return {
      key: _id ?? null,
      counters: {
        ...emptyCounters(),
        ...counters,
        ttftSumMs: ttft?.ttftSumMs ?? 0,
        ttftCount: ttft?.ttftCount ?? 0
      },
      latency: latencyBuckets,
      ttft: ttft?.ttftBuckets ?? []
    };
  });

  groups.sort(
    (a, b) =>
      orderValue(b, d.orderBy) - orderValue(a, d.orderBy) ||
      String(a.key).localeCompare(String(b.key))
  );

  let top = groups.slice(0, d.limit);
  let rest = groups.slice(d.limit);

  return {
    rows: top.map(toRow),
    other: rest.length ? toRow(mergeGroups(otherSeriesKey, rest)) : null,
    total: toRow(mergeGroups(null, groups))
  };
};

let bucketStartOf = (intervalMs: number) => {
  let receivedAtMs = { $toLong: '$timing.receivedAt' };

  return { $subtract: [receivedAtMs, { $mod: [receivedAtMs, intervalMs] }] };
};

let hasTtft = { $gte: ['$timing.timeToFirstTokenMs', 0] };

// Latency for every bucket as a whole, not per series.
export let usageTimelineLatencyStages = (d: { intervalMs: number }) => [
  {
    $group: {
      _id: { start: bucketStartOf(d.intervalMs), bucket: latencyBucketOf('$timing.totalMs') },
      requests: { $sum: 1 },
      latencySumMs: counterAccumulators.latencySumMs,
      ttftCount: sumIf(hasTtft),
      ttftSumMs: sumIf(hasTtft, '$timing.timeToFirstTokenMs')
    }
  },
  {
    $group: {
      _id: '$_id.start',
      requests: { $sum: '$requests' },
      latencySumMs: { $sum: '$latencySumMs' },
      ttftCount: { $sum: '$ttftCount' },
      ttftSumMs: { $sum: '$ttftSumMs' },
      latencyBuckets: { $push: { bucket: '$_id.bucket', count: '$requests' } }
    }
  }
];

export let usageTimelineStages = (d: {
  intervalMs: number;
  groupBy: UsageGroupBy | undefined;
}) => [
  {
    $group: {
      _id: { start: bucketStartOf(d.intervalMs), key: usageGroupKey(d.groupBy) },
      ...Object.fromEntries(
        liteKeys.map(key => [
          key,
          counterAccumulators[key as keyof typeof counterAccumulators]
        ])
      )
    }
  },
  { $sort: { '_id.start': 1 as const } }
];

let emptyLite = (): UsageRowLite =>
  Object.fromEntries(liteKeys.map(key => [key, 0])) as UsageRowLite;

let addLite = (target: UsageRowLite, source: UsageRowLite) => {
  for (let key of liteKeys) target[key] += source[key];
};

export let timelineSeriesKeyOf = (key: string | null, seriesKeys: Set<string | null>) =>
  seriesKeys.has(key) ? (key ?? noneSeriesKey) : otherSeriesKey;

// Series are the given keys (the top groups over the whole range) plus `other`; every bucket of the
// range is present, with zeros where nothing happened, so charts have no gaps.
export let buildUsageTimeline = (d: {
  range: UsageRange;
  rows: UsageTimelineDocument[];
  latency?: UsageTimelineLatencyDocument[];
  seriesKeys?: (string | null)[];
}) => {
  let seriesKeys = new Set(d.seriesKeys ?? []);
  let grouped = d.seriesKeys !== undefined;
  let byStart = new Map<number, UsageTimelineDocument[]>();
  let latencyByStart = new Map(
    (d.latency ?? []).map(document => [Number(document._id), document])
  );

  for (let row of d.rows) {
    let start = Number(row._id.start);
    byStart.set(start, [...(byStart.get(start) ?? []), row]);
  }

  let buckets = [];
  for (
    let start = d.range.from.getTime();
    start < d.range.to.getTime();
    start += d.range.intervalMs
  ) {
    let total = emptyLite();
    let series: Record<string, UsageRowLite> = {};

    for (let row of byStart.get(start) ?? []) {
      let { _id, ...lite } = row;
      let values = { ...emptyLite(), ...lite };
      addLite(total, values);

      if (!grouped) continue;

      let seriesKey = timelineSeriesKeyOf(_id.key ?? null, seriesKeys);
      series[seriesKey] ??= emptyLite();
      addLite(series[seriesKey]!, values);
    }

    let latency = latencyByStart.get(start);

    buckets.push({
      start: new Date(start),
      total,
      series,
      latencyMs: {
        avg: latency?.requests ? Math.round(latency.latencySumMs / latency.requests) : null,
        p50: latency ? percentileOf(latency.latencyBuckets, 0.5) : null
      },
      ttftMs: {
        avg: latency?.ttftCount ? Math.round(latency.ttftSumMs / latency.ttftCount) : null
      }
    });
  }

  return {
    interval: d.range.interval,
    from: d.range.from,
    to: d.range.to,
    buckets
  };
};
