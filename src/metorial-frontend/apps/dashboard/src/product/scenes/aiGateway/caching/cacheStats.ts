import type { ChartSeries } from '@metorial/chart';

export type CacheScope = 'token' | 'instance';

export type ResponseCacheValues = {
  enabled: boolean;
  ttlSeconds: number;
  scope: CacheScope;
};

export let minTtlSeconds = 60;
export let maxTtlSeconds = 7 * 24 * 60 * 60;

export let ttlPresets = [300, 3600, 86400, 604800];

export let formatTtl = (seconds: number) => {
  let units: [number, string][] = [
    [86400, 'day'],
    [3600, 'hour'],
    [60, 'minute']
  ];

  for (let [size, unit] of units) {
    if (seconds >= size && seconds % size == 0) {
      let count = seconds / size;
      return `${count} ${unit}${count == 1 ? '' : 's'}`;
    }
  }

  return `${seconds} seconds`;
};

export let ttlItems = (current: number) =>
  [...new Set([...ttlPresets, current])]
    .sort((a, b) => a - b)
    .map(seconds => ({ id: String(seconds), label: formatTtl(seconds) }));

let ratio = (part: number, whole: number) => (whole > 0 ? part / whole : null);

export let getCacheStats = (total: {
  requests: number;
  cacheHits: number;
  savedUsd: number;
  cacheReadTokens: number;
  inputTokens: number;
}) => ({
  hitRate: ratio(total.cacheHits, total.requests),
  hits: total.cacheHits,
  savedUsd: total.savedUsd,
  promptCacheRate: ratio(total.cacheReadTokens, total.inputTokens)
});

type TimelineBucket = { start: Date; total: { requests: number } };

export let getCacheTimelineSeries = (
  all: TimelineBucket[],
  hits: TimelineBucket[]
): ChartSeries[] => {
  let hitsByStart = new Map(hits.map(bucket => [new Date(bucket.start).getTime(), bucket]));

  return [
    {
      id: 'requests',
      name: 'All Requests',
      color: 'gray',
      style: 'dashed',
      entries: all.map(bucket => ({ key: bucket.start, value: bucket.total.requests }))
    },
    {
      id: 'hits',
      name: 'Cache Hits',
      color: 'green',
      style: 'area',
      entries: all.map(bucket => ({
        key: bucket.start,
        value: hitsByStart.get(new Date(bucket.start).getTime())?.total.requests ?? 0
      }))
    }
  ];
};
