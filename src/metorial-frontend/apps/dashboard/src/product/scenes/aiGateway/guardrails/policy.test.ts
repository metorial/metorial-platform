import { describe, expect, it } from 'vitest';
import { getHighlightSegments } from './highlight';
import {
  countPolicyChecks,
  draftToPolicy,
  getBlockedTermsErrors,
  getBlockedTermsStats,
  parseBlockedTerms,
  policyToDraft
} from './policy';

describe('guardrail policy', () => {
  it('turns an empty draft into null', () => {
    expect(draftToPolicy(policyToDraft(null))).toBeNull();
  });

  it('round-trips a stored policy', () => {
    let stored = {
      pii: { input: 'redact' as const, output: 'flag' as const, types: ['email' as const] },
      secrets: { input: 'block' as const, output: null },
      blockedTerms: { input: 'flag' as const, output: null, terms: ['Project Falcon', 'acme'] }
    };

    expect(draftToPolicy(policyToDraft(stored))).toEqual({
      pii: { input: 'redact', output: 'flag', types: ['email'] },
      secrets: { input: 'block' },
      blockedTerms: { input: 'flag', terms: ['Project Falcon', 'acme'] }
    });
    expect(countPolicyChecks(stored)).toBe(3);
  });

  it('omits pii types when none are selected', () => {
    let draft = policyToDraft(null);
    draft.pii.enabled = true;

    expect(draftToPolicy(draft)).toEqual({ pii: { input: 'redact' } });
  });

  it('parses blocked terms one per line, trimmed and deduplicated', () => {
    expect(parseBlockedTerms(' foo \n\nFoo\nbar baz\n')).toEqual(['foo', 'bar baz']);
    expect(getBlockedTermsStats('ab\ncd')).toEqual({
      terms: ['ab', 'cd'],
      count: 2,
      bytes: 4
    });
  });

  it('validates blocked terms', () => {
    expect(getBlockedTermsErrors('')).toEqual(['Add at least one term.']);
    expect(getBlockedTermsErrors('a\nok')[0]).toContain('at least 2 characters');
    expect(getBlockedTermsErrors('x'.repeat(101))[0]).toContain('longer than 100');
    expect(
      getBlockedTermsErrors(Array.from({ length: 501 }, (_, i) => `term${i}`).join('\n'))
    ).toEqual(['Use at most 500 terms; this list has 501.']);
    expect(getBlockedTermsErrors('fine\nterms')).toEqual([]);
  });
});

describe('guardrail highlights', () => {
  it('splits text around non-overlapping matches', () => {
    let match = (start: number, end: number) => ({
      check: 'pii',
      type: 'email',
      action: 'redact' as const,
      start,
      end
    });

    expect(
      getHighlightSegments('hi a@b.co and x', [match(3, 9), match(4, 6), match(14, 20)])
    ).toEqual([
      { kind: 'text', text: 'hi ' },
      { kind: 'match', text: 'a@b.co', match: match(3, 9) },
      { kind: 'text', text: ' and ' },
      { kind: 'match', text: 'x', match: match(14, 20) }
    ]);
  });
});
