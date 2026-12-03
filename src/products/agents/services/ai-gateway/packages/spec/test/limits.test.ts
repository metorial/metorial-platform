import { describe, expect, it } from 'vitest';
import {
  limitInputSchema,
  limitIntervalFromDb,
  limitIntervalToDb,
  platformLimitsSchema,
  toGatewayLimit
} from '../src/limits';

describe('limitInputSchema', () => {
  it('accepts every metric, interval and mode', () => {
    for (let input of [
      { metric: 'requests', amount: 60, interval: '1m' },
      { metric: 'tokens', amount: 100_000, interval: '1h' },
      { metric: 'tokens', amount: 1_000_000, interval: '1d' },
      {
        name: 'Monthly spend',
        metric: 'spend_usd',
        amount: 12.5,
        interval: '1mo',
        mode: 'monitor'
      }
    ]) {
      expect(limitInputSchema.validate(input).success).toBe(true);
    }
  });

  it.each([
    ['a zero amount', { metric: 'requests', amount: 0, interval: '1m' }],
    ['a negative amount', { metric: 'tokens', amount: -5, interval: '1m' }],
    ['an unknown metric', { metric: 'images', amount: 5, interval: '1m' }],
    ['an unknown interval', { metric: 'requests', amount: 5, interval: '1w' }],
    ['a missing interval', { metric: 'requests', amount: 5 }],
    ['an unknown mode', { metric: 'requests', amount: 5, interval: '1m', mode: 'warn' }],
    ['an empty name', { name: '', metric: 'requests', amount: 5, interval: '1m' }],
    ['the old object shape', { requestsPerMinute: 10 }]
  ])('rejects %s', (_, input) => {
    expect(limitInputSchema.validate(input).success).toBe(false);
  });
});

describe('limit interval mapping', () => {
  it('round-trips every database interval', () => {
    for (let [dbInterval, interval] of Object.entries(limitIntervalFromDb)) {
      expect(limitIntervalToDb[interval]).toBe(dbInterval);
    }
  });

  it('maps a limit row to the gateway shape', () => {
    expect(
      toGatewayLimit({
        id: 'aglm_1',
        metric: 'spend_usd',
        amount: 5,
        interval: 'month',
        mode: 'monitor',
        pool: 'shared',
        enforced: true
      })
    ).toEqual({
      id: 'aglm_1',
      metric: 'spend_usd',
      amount: 5,
      interval: '1mo',
      mode: 'monitor',
      pool: 'shared',
      enforced: true
    });
  });
});

describe('platformLimitsSchema', () => {
  it('accepts plan limits, including a zero allowance', () => {
    expect(
      platformLimitsSchema.validate([
        { metric: 'requests', amount: 100, intervalSeconds: 60 },
        { metric: 'tokens', amount: 50_000, intervalSeconds: 86_400 },
        { metric: 'metorial_spend_usd', amount: 0, intervalSeconds: 86_400 }
      ]).success
    ).toBe(true);
  });

  it.each([
    ['a negative amount', { metric: 'tokens', amount: -1, intervalSeconds: 60 }],
    ['an interval over a day', { metric: 'tokens', amount: 1, intervalSeconds: 86_401 }],
    ['a zero interval', { metric: 'tokens', amount: 1, intervalSeconds: 0 }],
    ['a fractional interval', { metric: 'tokens', amount: 1, intervalSeconds: 1.5 }],
    ['a tenant metric', { metric: 'spend_usd', amount: 1, intervalSeconds: 60 }]
  ])('rejects %s', (_, limit) => {
    expect(platformLimitsSchema.validate([limit]).success).toBe(false);
  });
});
