import { describe, expect, it } from 'vitest';
import { type DestinationLimits, encodeEntry, planBatches } from '../src';

let limits: DestinationLimits = {
  maxBatchBytes: 50,
  maxBatchCount: 3,
  maxEntryBytes: 30,
  batchOverheadBytes: 2,
  entrySeparatorBytes: 1
};

let entry = (size: number, meta: number) => encodeEntry('x'.repeat(size - 2), meta);

describe('planBatches', () => {
  it('respects the entry count limit', () => {
    let plan = planBatches(
      [1, 2, 3, 4, 5].map(i => entry(5, i)),
      limits
    );

    expect(plan.batches.map(batch => batch.map(e => e.meta))).toEqual([
      [1, 2, 3],
      [4, 5]
    ]);
  });

  it('respects the byte limit including overhead and separators', () => {
    let plan = planBatches(
      [1, 2, 3].map(i => entry(20, i)),
      limits
    );

    expect(plan.batches.map(batch => batch.map(e => e.meta))).toEqual([[1, 2], [3]]);

    for (let batch of plan.batches) {
      let bytes = 2 + batch.reduce((sum, e) => sum + e.bytes, 0) + (batch.length - 1);
      expect(bytes).toBeLessThanOrEqual(limits.maxBatchBytes);
    }
  });

  it('counts multi-byte characters as bytes', () => {
    let wide = encodeEntry('€'.repeat(10), 1);

    expect(wide.bytes).toBe(32);
    expect(planBatches([wide], limits).oversized).toEqual([wide]);
  });

  it('sets oversized entries aside and keeps the order of the rest', () => {
    let plan = planBatches([entry(5, 1), entry(31, 2), entry(5, 3)], limits);

    expect(plan.oversized.map(e => e.meta)).toEqual([2]);
    expect(plan.batches.map(batch => batch.map(e => e.meta))).toEqual([[1, 3]]);
  });

  it('returns nothing for no entries', () => {
    expect(planBatches([], limits)).toEqual({ batches: [], oversized: [] });
  });
});
