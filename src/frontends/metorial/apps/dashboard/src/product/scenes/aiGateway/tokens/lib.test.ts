import { describe, expect, it } from 'vitest';
import {
  getMetadataError,
  isModelPattern,
  normalizeAllowedModels,
  parseTokenStatusFilter,
  rankLimitsByUsage,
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
  let limits = [
    { id: 'low', amount: 100, used: 10 },
    { id: 'high', amount: 10, used: 9 },
    { id: 'unknown', amount: 100, used: null },
    { id: 'mid', amount: 100, used: 50 }
  ];

  it('ranks limits by how close they are to being reached', () => {
    expect(rankLimitsByUsage(limits).map(limit => limit.id)).toEqual([
      'high',
      'mid',
      'low',
      'unknown'
    ]);
    expect(rankLimitsByUsage(limits, 1).map(limit => limit.id)).toEqual(['high']);
  });

  it('handles an empty list', () => {
    expect(rankLimitsByUsage([])).toEqual([]);
  });
});
