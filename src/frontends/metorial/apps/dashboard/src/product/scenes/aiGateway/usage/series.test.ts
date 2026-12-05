import { describe, expect, it } from 'vitest';
import {
  cacheReadShare,
  describeGroupKey,
  describeRequestRate,
  errorRate,
  filterForGroupKey,
  formatDelta,
  getDelta,
  latencySeries,
  mergeGatewayFilter,
  splitSeries,
  trafficSeries,
  type GatewayBucketTotals,
  type GatewayTimeline
} from './series';

let totals = (overrides: Partial<GatewayBucketTotals> = {}): GatewayBucketTotals => ({
  requests: 0,
  succeeded: 0,
  failed: 0,
  rejected: 0,
  cancelled: 0,
  inputTokens: 0,
  outputTokens: 0,
  costUsd: 0,
  metorialCostUsd: 0,
  ...overrides
});

let first = new Date('2026-11-01T00:00:00Z');
let second = new Date('2026-11-01T01:00:00Z');

let timeline = (overrides: Partial<GatewayTimeline> = {}): GatewayTimeline => ({
  object: 'ai_gateway.usage_timeline',
  interval: '1h',
  from: first,
  to: second,
  groupBy: null,
  keys: [],
  buckets: [
    {
      start: first,
      total: totals({
        requests: 10,
        succeeded: 7,
        failed: 2,
        rejected: 1,
        inputTokens: 1000,
        outputTokens: 200,
        costUsd: 1.5,
        metorialCostUsd: 0.5
      }),
      series: {},
      latencyMs: { avg: 900, p50: 700 },
      timeToFirstTokenMs: { avg: 300 }
    },
    {
      start: second,
      total: totals({ requests: 1, cancelled: 1, costUsd: 0.2, metorialCostUsd: 0.4 }),
      series: {},
      latencyMs: { avg: null, p50: null },
      timeToFirstTokenMs: { avg: null }
    }
  ],
  ...overrides
});

describe('latencySeries', () => {
  it('draws average, median and time to first token, keeping gaps', () => {
    let series = latencySeries(timeline());

    expect(series.map(item => item.id)).toEqual(['avg', 'p50', 'ttft']);
    expect(series[0].entries.map(entry => entry.value)).toEqual([900, null]);
    expect(series[2].entries[0].value).toBe(300);
  });
});

describe('trafficSeries', () => {
  it('stacks requests by status', () => {
    let series = trafficSeries(timeline(), 'requests');

    expect(series.map(item => item.id)).toEqual([
      'succeeded',
      'failed',
      'rejected',
      'cancelled'
    ]);
    expect(series[0].entries).toEqual([
      { key: first, value: 7 },
      { key: second, value: 0 }
    ]);
    expect(series[3].entries[1].value).toBe(1);
  });

  it('splits spend into provider and Metorial billing, never negative', () => {
    let [provider, metorial] = trafficSeries(timeline(), 'spend');

    expect(provider.entries.map(entry => entry.value)).toEqual([1, 0]);
    expect(metorial.entries.map(entry => entry.value)).toEqual([0.5, 0.4]);
  });

  it('shows input and output tokens', () => {
    let [input, output] = trafficSeries(timeline(), 'tokens');

    expect(input.entries[0].value).toBe(1000);
    expect(output.entries[0].value).toBe(200);
  });
});

describe('splitSeries', () => {
  it('draws one series per key with readable none and other labels', () => {
    let series = splitSeries(
      timeline({
        groupBy: 'virtual_model',
        keys: [
          { key: 'aigvm_1', label: 'smart-router' },
          { key: 'none', label: null },
          { key: 'other', label: null }
        ],
        buckets: [
          {
            start: first,
            total: totals(),
            series: {
              aigvm_1: totals({ requests: 4, costUsd: 2 }),
              none: totals({ requests: 3 })
            },
            latencyMs: { avg: null, p50: null },
            timeToFirstTokenMs: { avg: null }
          }
        ]
      }),
      'spend'
    );

    expect(series.map(item => item.name)).toEqual([
      'smart-router',
      'Direct Model Calls',
      'Other'
    ]);
    expect(series[0].entries[0].value).toBe(2);
    expect(series[2].entries[0].value).toBe(0);
    expect(series[2].color).toBe('gray');
  });
});

describe('describeGroupKey', () => {
  it('prefers the label and falls back to the key', () => {
    expect(describeGroupKey('model', 'openai/gpt-5', 'GPT-5')).toBe('GPT-5');
    expect(describeGroupKey('model', 'openai/gpt-5', null)).toBe('openai/gpt-5');
    expect(describeGroupKey('virtual_model', null)).toBe('Direct Model Calls');
    expect(describeGroupKey('token', 'other')).toBe('Other');
  });
});

describe('filterForGroupKey', () => {
  it('maps a breakdown key onto the matching filter field', () => {
    expect(filterForGroupKey('model', 'openai/gpt-5')).toEqual({ model: ['openai/gpt-5'] });
    expect(filterForGroupKey('provider_connection', 'metorial')).toEqual({
      providerConnectionId: ['metorial']
    });
    expect(filterForGroupKey('rule', 'aigvm_1:hard')).toEqual({ ruleId: ['aigvm_1:hard'] });
    expect(filterForGroupKey('token', 'playground')).toEqual({ source: ['playground'] });
    expect(filterForGroupKey('status', 'failed')).toEqual({ status: ['failed'] });
  });

  it('returns null for keys that cannot be filtered', () => {
    expect(filterForGroupKey('virtual_model', null)).toBeNull();
    expect(filterForGroupKey('model', 'other')).toBeNull();
    expect(filterForGroupKey('error_code', 'upstream_rate_limited')).toBeNull();
    expect(filterForGroupKey('status', 'unknown')).toBeNull();
  });
});

describe('mergeGatewayFilter', () => {
  it('narrows a field to the clicked key and keeps the rest', () => {
    expect(
      mergeGatewayFilter({ model: ['a', 'b'], status: ['failed'] }, { model: ['a'] })
    ).toEqual({ model: ['a'], status: ['failed'] });
  });
});

describe('totals helpers', () => {
  it('computes error rate and cache share, null without data', () => {
    expect(errorRate({ requests: 200, failed: 3, rejected: 1 })).toBe(0.02);
    expect(errorRate({ requests: 0, failed: 0, rejected: 0 })).toBeNull();
    expect(cacheReadShare({ inputTokens: 1000, cacheReadTokens: 250 })).toBe(0.25);
    expect(cacheReadShare({ inputTokens: 0, cacheReadTokens: 0 })).toBeNull();
  });
});

describe('getDelta', () => {
  it('compares relative change and grades it by polarity', () => {
    expect(getDelta(110, 100, { polarity: 'higher' })).toMatchObject({
      direction: 'up',
      tone: 'good'
    });
    expect(getDelta(110, 100, { polarity: 'lower' })).toMatchObject({ tone: 'bad' });
    expect(getDelta(90, 100)).toMatchObject({ direction: 'down', tone: 'neutral' });
  });

  it('returns null without a usable previous value', () => {
    expect(getDelta(5, 0)).toBeNull();
    expect(getDelta(5, null)).toBeNull();
    expect(getDelta(null, 5)).toBeNull();
  });

  it('compares rates in absolute points', () => {
    let delta = getDelta(0.021, 0.02, { mode: 'absolute', polarity: 'lower' })!;
    expect(delta.tone).toBe('bad');
    expect(formatDelta(delta)).toBe('↑ 0.1 pt');
  });
});

describe('formatDelta', () => {
  it('formats relative changes with an arrow', () => {
    expect(formatDelta(getDelta(112, 100)!)).toBe('↑ 12%');
    expect(formatDelta(getDelta(95.5, 100)!)).toBe('↓ 4.5%');
    expect(formatDelta(getDelta(100, 100)!)).toBe('No change');
  });
});

describe('describeRequestRate', () => {
  it('uses hours for short ranges and days for long ones', () => {
    let to = new Date('2026-11-08T00:00:00Z');

    expect(describeRequestRate(240, { from: new Date('2026-11-07T00:00:00Z'), to })).toEqual({
      value: 10,
      unit: 'hour'
    });
    expect(describeRequestRate(700, { from: new Date('2026-11-01T00:00:00Z'), to })).toEqual({
      value: 100,
      unit: 'day'
    });
  });
});
