import { describe, expect, it } from 'vitest';
import {
  createLimitDraft,
  getLimitDraftErrors,
  isLimitDraftChanged,
  limitToDraft,
  toLimitCreateBody,
  toLimitUpdateBody,
  toTokenLimitsBody
} from './limitsEditor';

let saved = {
  id: 'lim_abc12345',
  name: 'Monthly',
  metric: 'spend_usd' as const,
  amount: 5000,
  interval: '1mo' as const,
  mode: 'enforce' as const
};

describe('limit drafts', () => {
  it('gives every new draft its own key', () => {
    expect(createLimitDraft().key).not.toBe(createLimitDraft().key);
  });

  it('turns a saved limit into a draft keyed by its id', () => {
    expect(limitToDraft(saved)).toEqual({
      key: saved.id,
      name: 'Monthly',
      metric: 'spend_usd',
      amount: 5000,
      interval: '1mo',
      mode: 'enforce'
    });
    expect(limitToDraft({ ...saved, name: null }).name).toBe('');
  });

  it('detects changes against the saved limit', () => {
    let draft = limitToDraft(saved);

    expect(isLimitDraftChanged(draft, saved)).toBe(false);
    expect(isLimitDraftChanged({ ...draft, name: ' Monthly ' }, saved)).toBe(false);
    expect(isLimitDraftChanged({ ...draft, name: 'Other' }, saved)).toBe(true);
    expect(isLimitDraftChanged({ ...draft, amount: 10 }, saved)).toBe(true);
    expect(isLimitDraftChanged({ ...draft, interval: '1d' }, saved)).toBe(true);
    expect(isLimitDraftChanged({ ...draft, mode: 'monitor' }, saved)).toBe(true);
  });

  it('builds create and update bodies', () => {
    let draft = { ...limitToDraft(saved), amount: 5000 };

    expect(toLimitCreateBody(draft)).toEqual({
      name: 'Monthly',
      metric: 'spend_usd',
      amount: 5000,
      interval: '1mo',
      mode: 'enforce'
    });
    expect(toLimitCreateBody({ ...draft, name: ' ' }).name).toBeUndefined();
    expect(toLimitUpdateBody(draft)).toEqual({
      name: 'Monthly',
      amount: 5000,
      interval: '1mo',
      mode: 'enforce'
    });
    expect(toLimitUpdateBody({ ...draft, name: '' }).name).toBeNull();
  });

  it('drops incomplete rows from the token body', () => {
    let drafts = [
      createLimitDraft({ amount: 10 }),
      createLimitDraft({ amount: null }),
      createLimitDraft({ amount: 0 })
    ];

    expect(toTokenLimitsBody(drafts)).toHaveLength(1);
    expect(toTokenLimitsBody(drafts)[0]).not.toHaveProperty('key');
  });

  it('reports invalid rows', () => {
    let drafts = [
      createLimitDraft({ key: 'a', amount: 10 }),
      createLimitDraft({ key: 'b', amount: null }),
      createLimitDraft({ key: 'c', amount: -1 })
    ];

    expect(getLimitDraftErrors(drafts)).toEqual({
      b: 'Enter an amount.',
      c: 'Must be greater than 0.'
    });
  });

  it('enforces the maximum', () => {
    let drafts = Array.from({ length: 3 }, (_, index) =>
      createLimitDraft({ key: `l${index}`, amount: 1 })
    );

    expect(getLimitDraftErrors(drafts, 2)).toEqual({ l2: 'At most 2 limits are allowed.' });
    expect(toTokenLimitsBody(drafts, 2)).toHaveLength(2);
  });
});
