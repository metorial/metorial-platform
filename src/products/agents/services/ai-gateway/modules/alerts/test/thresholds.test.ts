import { describe, expect, it } from 'vitest';
import {
  isThresholdCrossed,
  nextEvaluationAt,
  normalizeThresholds,
  pendingThresholds
} from '../src/lib/thresholds';

describe('isThresholdCrossed', () => {
  it('counts reaching the threshold exactly as crossed', () => {
    expect(isThresholdCrossed({ threshold: 80, used: 8, amount: 10 })).toBe(true);
    expect(isThresholdCrossed({ threshold: 80, used: 7.99, amount: 10 })).toBe(false);
  });

  it('avoids floating point drift on cent amounts', () => {
    expect(isThresholdCrossed({ threshold: 70, used: 0.07, amount: 0.1 })).toBe(true);
  });
});

describe('pendingThresholds', () => {
  it('notifies only the highest threshold crossed at once', () => {
    expect(
      pendingThresholds({ thresholds: [50, 80, 100], used: 9, amount: 10, fired: [] })
    ).toEqual([
      { threshold: 50, notified: false },
      { threshold: 80, notified: true }
    ]);
  });

  it('skips thresholds that already fired in the window', () => {
    expect(
      pendingThresholds({
        thresholds: [50, 80, 100],
        used: 10,
        amount: 10,
        fired: [50, 80]
      })
    ).toEqual([{ threshold: 100, notified: true }]);

    expect(
      pendingThresholds({ thresholds: [50, 80], used: 9, amount: 10, fired: [50, 80] })
    ).toEqual([]);
  });

  it('re-arms in a new window because nothing fired there yet', () => {
    expect(pendingThresholds({ thresholds: [80], used: 8, amount: 10, fired: [] })).toEqual([
      { threshold: 80, notified: true }
    ]);
  });

  it('records a threshold added below one that already fired without notifying', () => {
    expect(
      pendingThresholds({ thresholds: [50, 90], used: 9.5, amount: 10, fired: [90] })
    ).toEqual([{ threshold: 50, notified: false }]);
  });

  it('returns nothing below every threshold', () => {
    expect(
      pendingThresholds({ thresholds: [80, 100], used: 1, amount: 10, fired: [] })
    ).toEqual([]);
  });
});

describe('normalizeThresholds', () => {
  it('sorts and dedupes', () => {
    expect(normalizeThresholds([100, 80, 80])).toEqual([80, 100]);
  });

  it.each([[[]], [[10, 20, 30, 40, 50, 60]], [[0]], [[101]], [[50.5]]])(
    'rejects %j',
    thresholds => {
      expect(() => normalizeThresholds(thresholds)).toThrow();
    }
  );
});

describe('nextEvaluationAt', () => {
  let now = Date.UTC(2026, 10, 10);
  let windowEnd = Date.UTC(2026, 11, 1);
  let minute = 60_000;

  it('looks less often when far from the next threshold', () => {
    let at = nextEvaluationAt({
      now,
      windowEnd,
      thresholds: [80],
      fired: [],
      used: 1,
      amount: 10
    });

    expect(at.getTime()).toBe(now + 5 * minute);
  });

  it('looks every minute when close to the next threshold', () => {
    let at = nextEvaluationAt({
      now,
      windowEnd,
      thresholds: [80],
      fired: [],
      used: 7.9,
      amount: 10
    });

    expect(at.getTime()).toBe(now + minute);
  });

  it('waits for the next window once every threshold fired', () => {
    let at = nextEvaluationAt({
      now,
      windowEnd,
      thresholds: [80, 100],
      fired: [80, 100],
      used: 10,
      amount: 10
    });

    expect(at.getTime()).toBe(windowEnd);
  });

  it('never schedules past the end of the window', () => {
    let near = windowEnd - 1000;
    let at = nextEvaluationAt({
      now: near,
      windowEnd,
      thresholds: [80],
      fired: [],
      used: 1,
      amount: 10
    });

    expect(at.getTime()).toBe(windowEnd);
  });
});
