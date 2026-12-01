import { describe, expect, it } from 'vitest';
import { formatTtl, getCacheStats, getCacheTimelineSeries, ttlItems } from './cacheStats';

describe('cache stats', () => {
  it('formats time to live', () => {
    expect(formatTtl(300)).toBe('5 minutes');
    expect(formatTtl(3600)).toBe('1 hour');
    expect(formatTtl(604800)).toBe('7 days');
    expect(formatTtl(90)).toBe('90 seconds');
  });

  it('keeps a custom ttl in the options', () => {
    expect(ttlItems(7200).map(item => item.label)).toEqual([
      '5 minutes',
      '1 hour',
      '2 hours',
      '1 day',
      '7 days'
    ]);
  });

  it('computes rates, or null without traffic', () => {
    expect(
      getCacheStats({
        requests: 200,
        cacheHits: 50,
        savedUsd: 1.5,
        cacheReadTokens: 400,
        inputTokens: 1000
      })
    ).toEqual({ hitRate: 0.25, hits: 50, savedUsd: 1.5, promptCacheRate: 0.4 });

    expect(
      getCacheStats({
        requests: 0,
        cacheHits: 0,
        savedUsd: 0,
        cacheReadTokens: 0,
        inputTokens: 0
      }).hitRate
    ).toBeNull();
  });

  it('aligns cache hits to the all-requests buckets', () => {
    let start = (hour: number) => new Date(Date.UTC(2026, 0, 1, hour));
    let [all, hits] = getCacheTimelineSeries(
      [
        { start: start(0), total: { requests: 10 } },
        { start: start(1), total: { requests: 4 } }
      ],
      [{ start: start(1), total: { requests: 3 } }]
    );

    expect(all!.entries.map(entry => entry.value)).toEqual([10, 4]);
    expect(hits!.entries.map(entry => entry.value)).toEqual([0, 3]);
  });
});
