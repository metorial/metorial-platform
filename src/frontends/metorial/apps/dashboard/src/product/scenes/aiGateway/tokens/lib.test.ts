import { describe, expect, it } from 'vitest';
import {
  getClosestLimit,
  getMetadataError,
  isModelPattern,
  normalizeAllowedModels,
  parseTokenStatusFilter,
  rankTokensByLimitUsage,
  resolveTokenExpiry
} from './lib';

let now = new Date('2026-11-24T12:00:00.000Z');

describe('parseTokenStatusFilter', () => {
  it('defaults to active', () => {
    expect(parseTokenStatusFilter(null)).toBe('active');
    expect(parseTokenStatusFilter('unknown')).toBe('active');
  });

  it('accepts known filters', () => {
    expect(parseTokenStatusFilter('revoked')).toBe('revoked');
    expect(parseTokenStatusFilter('all')).toBe('all');
  });
});

describe('resolveTokenExpiry', () => {
  it('returns null for tokens that never expire', () => {
    expect(resolveTokenExpiry('never', null, now)).toBeNull();
  });

  it('adds the preset days to now', () => {
    expect(resolveTokenExpiry('30d', null, now)?.toISOString()).toBe(
      '2026-12-24T12:00:00.000Z'
    );
  });

  it('returns undefined when a custom date is missing', () => {
    expect(resolveTokenExpiry('custom', null, now)).toBeUndefined();

    let date = new Date('2027-01-01T00:00:00.000Z');
    expect(resolveTokenExpiry('custom', date, now)).toBe(date);
  });
});

describe('allowed models', () => {
  it('detects patterns', () => {
    expect(isModelPattern('openai/*')).toBe(true);
    expect(isModelPattern('openai/gpt-5')).toBe(false);
  });

  it('trims, drops empty values and dedupes', () => {
    expect(normalizeAllowedModels([' openai/* ', 'openai/*', '', 'support'])).toEqual([
      'openai/*',
      'support'
    ]);
  });
});

describe('getMetadataError', () => {
  it('ignores blank rows', () => {
    expect(getMetadataError([{ key: '', value: '' }])).toBeNull();
  });

  it('requires keys and rejects duplicates', () => {
    expect(getMetadataError([{ key: ' ', value: 'x' }])).toBe('Every value needs a key.');
    expect(
      getMetadataError([
        { key: 'team', value: 'a' },
        { key: 'team ', value: 'b' }
      ])
    ).toBe('The key "team" is used twice.');
  });

  it('limits value length', () => {
    expect(getMetadataError([{ key: 'k', value: 'x'.repeat(257) }])).toBe(
      'Values can be at most 256 characters.'
    );
  });
});

describe('limit ranking', () => {
  let tokens = [
    { id: 'none', limits: [] },
    { id: 'low', limits: [{ amount: 100, used: 10 }] },
    {
      id: 'high',
      limits: [
        { amount: 100, used: 20 },
        { amount: 10, used: 9 }
      ]
    },
    { id: 'mid', limits: [{ amount: 100, used: 50 }] }
  ];

  it('ranks tokens with limits by their closest limit', () => {
    expect(rankTokensByLimitUsage(tokens).map(token => token.id)).toEqual([
      'high',
      'mid',
      'low'
    ]);
    expect(rankTokensByLimitUsage(tokens, 1).map(token => token.id)).toEqual(['high']);
  });

  it('picks the closest limit', () => {
    expect(getClosestLimit(tokens[2]!.limits)).toEqual({ amount: 10, used: 9 });
    expect(getClosestLimit([])).toBeUndefined();
  });
});
