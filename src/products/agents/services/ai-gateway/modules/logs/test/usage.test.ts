import { describe, expect, it } from 'vitest';
import {
  buildUsageBreakdown,
  buildUsageTimeline,
  clampUsageFilter,
  percentileOf,
  previousUsageFilter,
  resolveUsageRange,
  usageGroupKey,
  usageGroupStages,
  usageTimelineLatencyStages,
  usageTimelineStages,
  type UsageGroupDocument,
  type UsageTimelineDocument
} from '../src/lib/usage';

let hourMs = 60 * 60 * 1000;
let dayMs = 24 * hourMs;

let group = (
  key: string | null,
  overrides: Partial<UsageGroupDocument> = {}
): UsageGroupDocument => ({
  _id: key,
  requests: 0,
  succeeded: 0,
  failed: 0,
  rejected: 0,
  cancelled: 0,
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  reasoningTokens: 0,
  costUsd: 0,
  metorialCostUsd: 0,
  customerCostUsd: 0,
  decisionCostUsd: 0,
  cacheHits: 0,
  savedUsd: 0,
  servedInputTokens: 0,
  servedOutputTokens: 0,
  guardrailBlocked: 0,
  guardrailFlagged: 0,
  latencySumMs: 0,
  latencyBuckets: [],
  ...overrides
});

let timelineRow = (
  start: string,
  key: string | null,
  requests: number
): UsageTimelineDocument => ({
  _id: { start: new Date(start).getTime(), key },
  requests,
  succeeded: requests,
  failed: 0,
  rejected: 0,
  cancelled: 0,
  inputTokens: requests * 10,
  outputTokens: requests,
  costUsd: requests * 0.01,
  metorialCostUsd: 0
});

describe('resolveUsageRange', () => {
  it('picks the smallest interval that keeps the range near 500 buckets', () => {
    let from = new Date('2026-11-01T00:00:00Z');

    expect(resolveUsageRange({ from, to: new Date('2026-11-02T00:00:00Z') }).interval).toBe(
      '5m'
    );
    expect(resolveUsageRange({ from, to: new Date('2026-11-08T00:00:00Z') }).interval).toBe(
      '1h'
    );
    expect(resolveUsageRange({ from, to: new Date('2027-11-01T00:00:00Z') }).interval).toBe(
      '1d'
    );
  });

  it('aligns the start to the bucket boundary', () => {
    let range = resolveUsageRange({
      from: new Date('2026-11-01T10:37:00Z'),
      to: new Date('2026-11-01T14:00:00Z'),
      interval: '1h'
    });

    expect(range.from).toEqual(new Date('2026-11-01T10:00:00Z'));
    expect(range.intervalMs).toBe(hourMs);
  });

  it('rejects empty ranges and ranges with too many buckets', () => {
    let from = new Date('2026-11-01T00:00:00Z');

    expect(() => resolveUsageRange({ from, to: from })).toThrow(/after/);
    expect(() =>
      resolveUsageRange({ from, to: new Date('2026-12-01T00:00:00Z'), interval: '5m' })
    ).toThrow(/1500/);
  });
});

describe('usage filter windows', () => {
  it('clamps the start to the retention window', () => {
    let to = new Date('2026-11-30T00:00:00Z');
    let filter = clampUsageFilter(
      { from: new Date('2026-01-01T00:00:00Z'), to, tokenIds: ['agtk_1'] },
      { retentionDays: 30 }
    );

    expect(filter.from).toEqual(new Date(to.getTime() - 30 * dayMs));
    expect(filter.tokenIds).toEqual(['agtk_1']);
  });

  it('rejects a range that ends before it starts', () => {
    let at = new Date('2026-11-01T00:00:00Z');
    expect(() => clampUsageFilter({ from: at, to: at }, { retentionDays: 30 })).toThrow(
      /after/
    );
  });

  it('builds the previous window of the same length', () => {
    let previous = previousUsageFilter({
      from: new Date('2026-11-08T00:00:00Z'),
      to: new Date('2026-11-15T00:00:00Z'),
      modelSlugs: ['openai/gpt-6']
    });

    expect(previous).toEqual({
      from: new Date('2026-11-01T00:00:00Z'),
      to: new Date('2026-11-08T00:00:00Z'),
      modelSlugs: ['openai/gpt-6']
    });
  });
});

describe('usageGroupKey', () => {
  it('reports platform routes as the metorial provider and connection', () => {
    let provider = JSON.stringify(usageGroupKey('provider'));
    let connection = JSON.stringify(usageGroupKey('provider_connection'));

    expect(provider).toContain('"platform"');
    expect(provider).toContain('"metorial"');
    expect(connection).toContain('"metorial"');
  });

  it('groups playground requests under one token key', () => {
    expect(JSON.stringify(usageGroupKey('token'))).toContain('"playground"');
  });

  it('uses no grouping key without a group by', () => {
    expect(usageGroupKey(undefined)).toBeNull();
  });
});

describe('aggregation stages', () => {
  it('avoid operators DocumentDB does not support', () => {
    let stages = JSON.stringify([
      ...usageGroupStages('model'),
      ...usageTimelineStages({ intervalMs: hourMs, groupBy: 'provider' }),
      ...usageTimelineLatencyStages({ intervalMs: hourMs })
    ]);

    for (let operator of ['$dateTrunc', '$percentile', '$facet', '$median']) {
      expect(stages).not.toContain(operator);
    }
  });

  it('buckets time by epoch arithmetic', () => {
    let [stage] = usageTimelineStages({ intervalMs: hourMs, groupBy: undefined });

    expect(stage).toMatchObject({
      $group: {
        _id: {
          start: {
            $subtract: [
              { $toLong: '$timing.receivedAt' },
              { $mod: [{ $toLong: '$timing.receivedAt' }, hourMs] }
            ]
          }
        }
      }
    });
  });
});

describe('percentileOf', () => {
  it('returns the midpoint of the bucket holding the rank', () => {
    let buckets = [
      { bucket: 32, count: 50 },
      { bucket: 48, count: 45 },
      { bucket: 64, count: 5 }
    ];

    expect(percentileOf(buckets, 0.5)).toBe(Math.round(10 ** (32.5 / 16) - 1));
    expect(percentileOf(buckets, 0.95)).toBe(Math.round(10 ** (48.5 / 16) - 1));
    expect(percentileOf(buckets, 0.99)).toBe(Math.round(10 ** (64.5 / 16) - 1));
  });

  it('is within 10% of the true value', () => {
    let latencies = Array.from({ length: 1000 }, (_, index) => 100 + index * 3);
    let counts = new Map<number, number>();
    for (let latency of latencies) {
      let bucket = Math.floor(Math.log10(latency + 1) * 16);
      counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
    }

    let p95 = percentileOf(
      [...counts].map(([bucket, count]) => ({ bucket, count })),
      0.95
    )!;

    expect(Math.abs(p95 - latencies[949]!) / latencies[949]!).toBeLessThan(0.1);
  });

  it('is null without samples', () => {
    expect(percentileOf([], 0.5)).toBeNull();
  });
});

describe('buildUsageBreakdown', () => {
  it('keeps the top groups and folds the rest into other', () => {
    let result = buildUsageBreakdown({
      groups: [
        group('a', { requests: 5, costUsd: 0.5 }),
        group('b', { requests: 10, costUsd: 0.1 }),
        group('c', { requests: 1, costUsd: 0.05 }),
        group('d', { requests: 2, costUsd: 0.02 })
      ],
      ttft: [],
      orderBy: 'requests',
      limit: 2
    });

    expect(result.rows.map(row => row.key)).toEqual(['b', 'a']);
    expect(result.other).toMatchObject({ key: 'other', requests: 3, costUsd: 0.07 });
    expect(result.total).toMatchObject({ key: null, requests: 18 });
  });

  it('orders by cost and tokens', () => {
    let groups = [
      group('cheap', { requests: 9, costUsd: 0.01, inputTokens: 900 }),
      group('pricey', { requests: 1, costUsd: 1, inputTokens: 10 })
    ];

    expect(
      buildUsageBreakdown({ groups, ttft: [], orderBy: 'cost', limit: 5 }).rows[0]!.key
    ).toBe('pricey');
    expect(
      buildUsageBreakdown({ groups, ttft: [], orderBy: 'tokens', limit: 5 }).rows[0]!.key
    ).toBe('cheap');
  });

  it('merges latency buckets and time to first token per group', () => {
    let result = buildUsageBreakdown({
      groups: [
        group('a', {
          requests: 4,
          latencySumMs: 4000,
          latencyBuckets: [
            { bucket: 48, count: 3 },
            { bucket: 50, count: 1 }
          ]
        })
      ],
      ttft: [
        { _id: 'a', ttftCount: 2, ttftSumMs: 300, ttftBuckets: [{ bucket: 35, count: 2 }] }
      ],
      orderBy: 'requests',
      limit: 5
    });

    expect(result.rows[0]!.latencyMs).toEqual({
      p50: Math.round(10 ** (48.5 / 16) - 1),
      p95: Math.round(10 ** (50.5 / 16) - 1),
      avg: 1000
    });
    expect(result.rows[0]!.ttftMs).toEqual({
      p50: Math.round(10 ** (35.5 / 16) - 1),
      avg: 150
    });
    expect(result.other).toBeNull();
  });

  it('reports cache and guardrail counters', () => {
    let result = buildUsageBreakdown({
      groups: [group('a', { requests: 3, cacheHits: 2, savedUsd: 0.4, guardrailBlocked: 1 })],
      ttft: [],
      orderBy: 'requests',
      limit: 5
    });

    expect(result.total).toMatchObject({
      cacheHits: 2,
      savedUsd: 0.4,
      guardrailBlocked: 1,
      guardrailFlagged: 0
    });
  });
});

describe('buildUsageTimeline', () => {
  let range = resolveUsageRange({
    from: new Date('2026-11-01T00:00:00Z'),
    to: new Date('2026-11-01T03:00:00Z'),
    interval: '1h'
  });

  it('fills empty buckets with zeros', () => {
    let timeline = buildUsageTimeline({
      range,
      rows: [timelineRow('2026-11-01T01:00:00Z', null, 4)]
    });

    expect(timeline.buckets.map(bucket => bucket.total.requests)).toEqual([0, 4, 0]);
    expect(timeline.buckets[1]).toMatchObject({
      start: new Date('2026-11-01T01:00:00Z'),
      total: { inputTokens: 40, costUsd: 0.04 },
      series: {}
    });
  });

  it('splits buckets into the series keys plus other and none', () => {
    let timeline = buildUsageTimeline({
      range,
      rows: [
        timelineRow('2026-11-01T00:00:00Z', 'a', 3),
        timelineRow('2026-11-01T00:00:00Z', 'b', 2),
        timelineRow('2026-11-01T00:00:00Z', 'c', 1),
        timelineRow('2026-11-01T02:00:00Z', null, 5)
      ],
      seriesKeys: ['a', null]
    });

    expect(timeline.buckets[0]!.total.requests).toBe(6);
    expect(timeline.buckets[0]!.series).toMatchObject({
      a: { requests: 3 },
      other: { requests: 3 }
    });
    expect(timeline.buckets[2]!.series).toMatchObject({ none: { requests: 5 } });
  });

  it('adds the latency of every bucket, with nulls where nothing happened', () => {
    let timeline = buildUsageTimeline({
      range,
      rows: [timelineRow('2026-11-01T01:00:00Z', null, 4)],
      latency: [
        {
          _id: new Date('2026-11-01T01:00:00Z').getTime(),
          requests: 4,
          latencySumMs: 4000,
          latencyBuckets: [
            { bucket: 32, count: 3 },
            { bucket: 48, count: 1 }
          ],
          ttftCount: 2,
          ttftSumMs: 501
        }
      ]
    });

    expect(timeline.buckets[1]).toMatchObject({
      latencyMs: { avg: 1000, p50: percentileOf([{ bucket: 32, count: 1 }], 0.5) },
      ttftMs: { avg: 251 }
    });
    expect(timeline.buckets[0]).toMatchObject({
      latencyMs: { avg: null, p50: null },
      ttftMs: { avg: null }
    });
  });
});
