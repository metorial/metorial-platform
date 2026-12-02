import { describe, expect, it } from 'vitest';
import { getHighlightSegments } from './highlight';
import {
  addBlockedTerms,
  countPolicyChecks,
  draftToPolicy,
  getBlockedTermsErrors,
  getPolicyDraftErrors,
  isCheckDifferent,
  piiTypes,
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

  it('selects every pii type when the stored policy names none', () => {
    let draft = policyToDraft({ pii: { input: 'redact' } });

    expect(draft.pii.types).toHaveLength(piiTypes.length);
    expect(draftToPolicy(draft)).toEqual({ pii: { input: 'redact' } });
  });

  it('requires at least one pii type while the check is on', () => {
    let draft = policyToDraft({ pii: { input: 'redact' } });
    draft.pii.types = [];

    expect(getPolicyDraftErrors(draft)).toEqual(['Pick at least one personal data type.']);
    draft.pii.action = 'off';
    expect(getPolicyDraftErrors(draft)).toEqual([]);
  });

  it('adds terms from pasted lists, deduplicated and length checked', () => {
    expect(addBlockedTerms(['Foo'], ' foo, bar baz\na\n' + 'x'.repeat(101))).toEqual({
      terms: ['Foo', 'bar baz'],
      rejected: ['a', 'x'.repeat(101)]
    });
  });

  it('validates blocked terms', () => {
    expect(getBlockedTermsErrors([])).toEqual(['Add at least one custom term.']);
    expect(getBlockedTermsErrors(Array.from({ length: 501 }, (_, i) => `term${i}`))).toEqual([
      'Use at most 500 terms; this list has 501.'
    ]);
    expect(getBlockedTermsErrors(['fine', 'terms'])).toEqual([]);
  });

  it('compares a single check between drafts', () => {
    let a = policyToDraft({ pii: { input: 'redact' }, secrets: { input: 'block' } });
    let b = policyToDraft({
      pii: { input: 'redact', output: 'flag' },
      secrets: { input: 'block' }
    });

    expect(isCheckDifferent(a, b, 'pii')).toBe(true);
    expect(isCheckDifferent(a, b, 'secrets')).toBe(false);

    b.secrets.flagOutput = true;
    b.secrets.action = 'off';
    a.secrets.action = 'off';
    expect(isCheckDifferent(a, b, 'secrets')).toBe(false);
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
