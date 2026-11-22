import { describe, expect, it } from 'vitest';
import {
  getCompactionTokens,
  isCompactionBlockMetadata,
  parseGatewayCostUsd
} from './gatewayCost';

describe('parseGatewayCostUsd', () => {
  it('parses string and number costs', () => {
    expect(parseGatewayCostUsd({ gateway: { cost: '0.0123' } })).toBe(0.0123);
    expect(parseGatewayCostUsd({ gateway: { cost: 0.5 } })).toBe(0.5);
    expect(parseGatewayCostUsd({ gateway: { cost: '0' } })).toBe(0);
  });

  it('ignores missing, empty and invalid costs', () => {
    expect(parseGatewayCostUsd(undefined)).toBeUndefined();
    expect(parseGatewayCostUsd({})).toBeUndefined();
    expect(parseGatewayCostUsd({ gateway: {} })).toBeUndefined();
    expect(parseGatewayCostUsd({ gateway: { cost: '' } })).toBeUndefined();
    expect(parseGatewayCostUsd({ gateway: { cost: 'abc' } })).toBeUndefined();
    expect(parseGatewayCostUsd({ gateway: { cost: -1 } })).toBeUndefined();
  });
});

describe('compaction metadata', () => {
  it('detects compaction blocks', () => {
    expect(isCompactionBlockMetadata({ anthropic: { type: 'compaction' } })).toBe(true);
    expect(isCompactionBlockMetadata({ anthropic: { type: 'text' } })).toBe(false);
    expect(isCompactionBlockMetadata(undefined)).toBe(false);
  });

  it('reads token counts from the iterations', () => {
    expect(
      getCompactionTokens({
        anthropic: {
          iterations: [
            { type: 'compaction', inputTokens: 150_000 },
            { type: 'message', inputTokens: 12_000 }
          ]
        }
      })
    ).toEqual({ before: 150_000, after: 12_000 });
    expect(getCompactionTokens(undefined)).toEqual({ before: undefined, after: undefined });
  });
});
