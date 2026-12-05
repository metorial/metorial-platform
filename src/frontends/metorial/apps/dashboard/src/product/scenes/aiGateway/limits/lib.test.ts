import { describe, expect, it } from 'vitest';
import type { GatewayLimit } from '../common/format';
import {
  describeTrigger,
  describeTriggerDelivery,
  findBudget,
  formatIntervalSeconds,
  formatPlanLimitLabel,
  getBudgetStatus,
  getWarnAt,
  projectSpend,
  suggestBudget,
  toBudgetThresholds
} from './lib';

let limit = (overrides: Partial<GatewayLimit> = {}) =>
  ({
    id: 'aglm_1',
    scope: 'instance',
    token: null,
    consumer: null,
    metric: 'spend_usd',
    mode: 'enforce',
    interval: '1mo',
    amount: 100,
    used: 40,
    windowStart: new Date('2026-11-01T00:00:00.000Z'),
    resetsAt: new Date('2026-12-01T00:00:00.000Z'),
    ...overrides
  }) as GatewayLimit;

let now = new Date('2026-11-21T00:00:00.000Z');

describe('findBudget', () => {
  it('prefers a monthly enforced instance spend limit', () => {
    let budget = findBudget([
      limit({ id: 'requests', metric: 'requests' }),
      limit({ id: 'daily', interval: '1d' }),
      limit({ id: 'monitor', mode: 'monitor' }),
      limit({ id: 'monthly' })
    ]);

    expect(budget?.id).toBe('monthly');
  });

  it('falls back to other spend intervals and returns null without one', () => {
    expect(findBudget([limit({ id: 'daily', interval: '1d' })])?.id).toBe('daily');
    expect(findBudget([limit({ metric: 'tokens' })])).toBeNull();
  });
});

describe('projectSpend', () => {
  it('projects spend to the end of the window', () => {
    let projection = projectSpend(limit({ used: 40 }), now);

    expect(projection.projected).toBeCloseTo(60);
    expect(projection.reachedAt).toBeNull();
  });

  it('dates when the amount is reached at the current pace', () => {
    let projection = projectSpend(limit({ used: 80 }), now);

    expect(projection.projected).toBeCloseTo(120);
    expect(projection.reachedAt?.toISOString()).toBe('2026-11-26T00:00:00.000Z');
  });

  it('skips projections early in the window or without usage', () => {
    expect(projectSpend(limit(), new Date('2026-11-02T00:00:00.000Z')).projected).toBeNull();
    expect(projectSpend(limit({ used: null }), now).projected).toBeNull();
  });
});

describe('getBudgetStatus', () => {
  it('reports reached, over pace and on track budgets', () => {
    let reachedAt = new Date();

    expect(getBudgetStatus(limit({ used: 100 }), { projected: 100, reachedAt: null })).toBe(
      'reached'
    );
    expect(getBudgetStatus(limit({ used: 80 }), { projected: 120, reachedAt })).toBe(
      'over_pace'
    );
    expect(getBudgetStatus(limit({ used: 40 }), { projected: 60, reachedAt: null })).toBe(
      'on_track'
    );
  });
});

describe('alert thresholds', () => {
  it('reads the warning threshold below 100%', () => {
    expect(getWarnAt({ thresholds: [50, 80, 100] })).toBe(50);
    expect(getWarnAt({ thresholds: [100] })).toBeNull();
    expect(getWarnAt(null)).toBeNull();
  });

  it('always notifies when the budget is reached', () => {
    expect(toBudgetThresholds(75)).toEqual([75, 100]);
    expect(toBudgetThresholds(100)).toEqual([100]);
  });
});

describe('suggestBudget', () => {
  it('adds headroom and rounds to a readable amount', () => {
    expect(suggestBudget(4120)).toBe(5000);
    expect(suggestBudget(120)).toBe(150);
    expect(suggestBudget(30)).toBe(40);
  });

  it('never suggests less than $20', () => {
    expect(suggestBudget(3)).toBe(20);
    expect(suggestBudget(0.05)).toBe(20);
    expect(suggestBudget(0)).toBe(20);
    expect(suggestBudget(null)).toBe(20);
  });
});

describe('describeTrigger', () => {
  let alert = (overrides: Record<string, unknown> = {}) =>
    ({
      scope: 'instance',
      token: null,
      consumer: null,
      limit: limit(),
      ...overrides
    }) as Parameters<typeof describeTrigger>[1];

  it('names budget triggers', () => {
    expect(describeTrigger({ threshold: 80, limitAlertId: 'a' }, alert(), 'aglm_1')).toBe(
      'Budget reached 80%'
    );
    expect(describeTrigger({ threshold: 100, limitAlertId: 'a' }, alert(), 'aglm_1')).toBe(
      'Budget reached'
    );
  });

  it('names the token or consumer of other limits', () => {
    let tokenAlert = alert({
      scope: 'token',
      token: { id: 'tok', name: 'support-bot' },
      limit: limit({ id: 'other', amount: 200, interval: '1d' })
    });

    expect(describeTrigger({ threshold: 100, limitAlertId: 'a' }, tokenAlert, 'aglm_1')).toBe(
      'support-bot ($200 / day) reached its limit'
    );
    expect(describeTrigger({ threshold: 90, limitAlertId: null }, undefined, null)).toBe(
      'A deleted limit reached 90%'
    );
  });

  it('describes delivery', () => {
    let base = { deliveredAt: new Date(), deliveryError: null, recipientCount: 3 };

    expect(describeTriggerDelivery(base)).toBe('Emailed 3 people');
    expect(describeTriggerDelivery({ ...base, deliveredAt: null })).toBe('Sending');
    expect(describeTriggerDelivery({ ...base, deliveryError: 'no_recipients' })).toBe(
      'Nobody to email'
    );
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
