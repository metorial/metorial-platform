import { describe, expect, it } from 'vitest';
import {
  isThresholdCrossed,
  normalizeRecipients,
  normalizeThresholds,
  pendingThresholds
} from '../src/lib/thresholds';

describe('isThresholdCrossed', () => {
  it('counts reaching the threshold exactly as crossed', () => {
    expect(isThresholdCrossed({ threshold: 80, usedUsd: 8, limitUsd: 10 })).toBe(true);
    expect(isThresholdCrossed({ threshold: 80, usedUsd: 7.99, limitUsd: 10 })).toBe(false);
  });

  it('avoids floating point drift on cent amounts', () => {
    expect(isThresholdCrossed({ threshold: 70, usedUsd: 0.07, limitUsd: 0.1 })).toBe(true);
  });
});

describe('pendingThresholds', () => {
  it('notifies only the highest threshold crossed at once', () => {
    expect(
      pendingThresholds({ thresholds: [50, 80, 100], usedUsd: 9, limitUsd: 10, fired: [] })
    ).toEqual([
      { threshold: 50, notified: false },
      { threshold: 80, notified: true }
    ]);
  });

  it('skips thresholds that already fired in the window', () => {
    expect(
      pendingThresholds({
        thresholds: [50, 80, 100],
        usedUsd: 10,
        limitUsd: 10,
        fired: [50, 80]
      })
    ).toEqual([{ threshold: 100, notified: true }]);

    expect(
      pendingThresholds({ thresholds: [50, 80], usedUsd: 9, limitUsd: 10, fired: [50, 80] })
    ).toEqual([]);
  });

  it('re-arms in a new window because nothing fired there yet', () => {
    expect(
      pendingThresholds({ thresholds: [80], usedUsd: 8, limitUsd: 10, fired: [] })
    ).toEqual([{ threshold: 80, notified: true }]);
  });

  it('records a threshold added below one that already fired without notifying', () => {
    expect(
      pendingThresholds({ thresholds: [50, 90], usedUsd: 9.5, limitUsd: 10, fired: [90] })
    ).toEqual([{ threshold: 50, notified: false }]);
  });

  it('returns nothing below every threshold', () => {
    expect(
      pendingThresholds({ thresholds: [80, 100], usedUsd: 1, limitUsd: 10, fired: [] })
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

describe('normalizeRecipients', () => {
  it('trims and dedupes member refs', () => {
    expect(
      normalizeRecipients({ notifyAdmins: false, memberRefs: [' om_1', 'om_1', ''] })
    ).toEqual({ notifyAdmins: false, memberRefs: ['om_1'] });
  });

  it('needs at least one recipient', () => {
    expect(() => normalizeRecipients({ notifyAdmins: false, memberRefs: [] })).toThrow(
      /recipient/
    );
    expect(normalizeRecipients({ notifyAdmins: true, memberRefs: [] })).toEqual({
      notifyAdmins: true,
      memberRefs: []
    });
  });

  it('caps the member list', () => {
    let memberRefs = Array.from({ length: 51 }, (_, i) => `om_${i}`);

    expect(() => normalizeRecipients({ notifyAdmins: false, memberRefs })).toThrow(/50/);
  });
});
