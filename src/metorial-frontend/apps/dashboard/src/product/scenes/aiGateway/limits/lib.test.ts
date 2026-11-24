import { describe, expect, it } from 'vitest';
import { formatIntervalSeconds, formatPlanLimitLabel, getSpendForecast } from './lib';

let spendLimit = (overrides: Partial<Parameters<typeof getSpendForecast>[0]> = {}) => ({
  metric: 'spend_usd' as const,
  mode: 'enforce' as const,
  amount: 100,
  used: 80,
  windowStart: new Date('2026-11-01T00:00:00.000Z'),
  resetsAt: new Date('2026-12-01T00:00:00.000Z'),
  ...overrides
});

let now = new Date('2026-11-21T00:00:00.000Z');

describe('getSpendForecast', () => {
  it('ignores limits below the threshold, monitor limits and other metrics', () => {
    expect(getSpendForecast(spendLimit({ used: 50 }), now)).toBeNull();
    expect(getSpendForecast(spendLimit({ mode: 'monitor' }), now)).toBeNull();
    expect(getSpendForecast(spendLimit({ metric: 'requests' }), now)).toBeNull();
  });

  it('projects when the limit is reached at the current rate', () => {
    let forecast = getSpendForecast(spendLimit(), now);

    expect(forecast?.ratio).toBeCloseTo(0.8);
    expect(forecast?.reached).toBe(false);
    expect(forecast?.reachedAt?.toISOString()).toBe('2026-11-26T00:00:00.000Z');
  });

  it('skips the projection when the window resets first', () => {
    let forecast = getSpendForecast(
      spendLimit({ used: 75 }),
      new Date('2026-11-28T00:00:00.000Z')
    );

    expect(forecast?.reachedAt).toBeNull();
  });

  it('reports reached limits', () => {
    expect(getSpendForecast(spendLimit({ used: 120 }), now)).toEqual({
      ratio: 1.2,
      reached: true,
      reachedAt: null
    });
  });
});

describe('plan limit labels', () => {
  it('names intervals', () => {
    expect(formatIntervalSeconds(60)).toBe('minute');
    expect(formatIntervalSeconds(24 * 60 * 60)).toBe('day');
    expect(formatIntervalSeconds(30 * 24 * 60 * 60)).toBe('month');
    expect(formatIntervalSeconds(3 * 24 * 60 * 60)).toBe('3 days');
    expect(formatIntervalSeconds(90)).toBe('90 seconds');
  });

  it('combines metric and interval', () => {
    expect(formatPlanLimitLabel({ metric: 'requests', intervalSeconds: 60 })).toBe(
      'Requests per minute'
    );
    expect(
      formatPlanLimitLabel({
        metric: 'metorial_spend_usd',
        intervalSeconds: 30 * 24 * 60 * 60
      })
    ).toBe('Metorial-billed spend per month');
  });
});
