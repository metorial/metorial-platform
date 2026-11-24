import { describe, expect, it, vi } from 'vitest';

vi.mock('@metorial/multi-region', () => ({ deploymentIdentifier: 'us1' }));

let {
  createCellScopedState,
  decodeActionValue,
  encodeActionValue,
  getStateCell,
  isLocalActionValue
} = await import('../src/lib/actions');

describe('action values', () => {
  it('round-trips values and tags them with the current cell', () => {
    let raw = encodeActionValue({ s: 'conv', m: 'msg', t: 'tool' });

    expect(decodeActionValue(raw)).toEqual({ c: 'us1', s: 'conv', m: 'msg', t: 'tool' });
    expect(isLocalActionValue(decodeActionValue(raw))).toBe(true);
  });

  it('keeps an explicit cell so pickers can route to the link owner', () => {
    let value = decodeActionValue(encodeActionValue({ l: 'link' }, 'eu1'));

    expect(value?.c).toBe('eu1');
    expect(isLocalActionValue(value)).toBe(false);
  });

  it('ignores values that are not ours', () => {
    expect(decodeActionValue('approve')).toBeNull();
    expect(decodeActionValue('{"s":"x"}')).toBeNull();
    expect(decodeActionValue(undefined)).toBeNull();
  });

  it('prefixes OAuth state with the cell', () => {
    let state = createCellScopedState('random');

    expect(state).toBe('us1.random');
    expect(getStateCell(state)).toBe('us1');
  });
});
