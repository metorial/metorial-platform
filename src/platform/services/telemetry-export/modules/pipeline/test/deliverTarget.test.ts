import { expect, it, vi } from 'vitest';
import { deliverTarget } from '../src/internal/deliverTarget';

let { findTarget, findChunks, updateTargets } = vi.hoisted(() => ({
  findTarget: vi.fn(),
  findChunks: vi.fn(),
  updateTargets: vi.fn()
}));

vi.mock('@mtsrc/telemetry-export-db', () => ({
  db: {
    target: { findUnique: findTarget, updateMany: updateTargets },
    chunk: { findMany: findChunks }
  }
}));

vi.mock('@mtsrc/telemetry-export-module-config', () => ({}));

it('preserves a replacement lease when the stale worker finishes', async () => {
  let target = {
    oid: 1n,
    cursorSeq: 0n,
    source: { status: 'active' },
    destination: { status: 'active' }
  };
  let heldUntil: Date | null = null;
  let replacementUntil = new Date(Date.now() + 5 * 60_000);
  findTarget.mockResolvedValue(target);

  updateTargets.mockImplementation(async ({ where, data }) => {
    if ('deliveryLeaseUntil' in where && where.deliveryLeaseUntil !== heldUntil) {
      return { count: 0 };
    }

    heldUntil = data.deliveryLeaseUntil;
    return { count: 1 };
  });
  findChunks.mockImplementation(async () => {
    heldUntil = replacementUntil;
    return [];
  });

  expect(await deliverTarget({ targetOid: target.oid })).toBe('idle');
  expect(heldUntil).toEqual(replacementUntil);
});
