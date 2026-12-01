import { describe, expect, it } from 'vitest';
import {
  createLimitDraft,
  generateLimitId,
  getLimitDraftErrors,
  limitsToDrafts,
  toLimitsBody
} from './limitsEditor';

describe('limit drafts', () => {
  it('generates ids in the server format', () => {
    expect(generateLimitId()).toMatch(/^lim_[a-z0-9]{8}$/);
    expect(createLimitDraft().id).toMatch(/^lim_[a-z0-9]{8}$/);
  });

  it('round-trips existing limits and keeps their ids', () => {
    let limits = [
      {
        id: 'lim_abc12345',
        metric: 'spend_usd' as const,
        amount: 5000,
        interval: '1mo' as const,
        mode: 'enforce' as const
      }
    ];

    expect(toLimitsBody(limitsToDrafts(limits))).toEqual(limits);
  });

  it('drops incomplete rows from the body', () => {
    let drafts = [
      createLimitDraft({ id: 'a', amount: 10 }),
      createLimitDraft({ id: 'b', amount: null }),
      createLimitDraft({ id: 'c', amount: 0 })
    ];

    expect(toLimitsBody(drafts).map(limit => limit.id)).toEqual(['a']);
  });

  it('reports invalid rows', () => {
    let drafts = [
      createLimitDraft({ id: 'a', amount: 10 }),
      createLimitDraft({ id: 'a', amount: 10 }),
      createLimitDraft({ id: 'b', amount: null }),
      createLimitDraft({ id: 'c', amount: -1 }),
      createLimitDraft({ id: 'Bad Id', amount: 1 })
    ];

    expect(getLimitDraftErrors(drafts)).toEqual({
      a: 'Duplicate limit ID.',
      b: 'Enter an amount.',
      c: 'Must be greater than 0.',
      'Bad Id': 'Invalid limit ID.'
    });
  });

  it('enforces the maximum', () => {
    let drafts = Array.from({ length: 3 }, (_, index) =>
      createLimitDraft({ id: `l${index}`, amount: 1 })
    );

    expect(getLimitDraftErrors(drafts, 2)).toEqual({ l2: 'At most 2 limits are allowed.' });
    expect(toLimitsBody(drafts, 2)).toHaveLength(2);
  });
});
