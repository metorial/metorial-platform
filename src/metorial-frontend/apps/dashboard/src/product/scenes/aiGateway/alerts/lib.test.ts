import { describe, expect, it } from 'vitest';
import {
  countAlertsByLimit,
  formatLastTrigger,
  formatSpendAlertTarget,
  getRecipientsError,
  getSpendLimits,
  getThresholdsError,
  sortThresholds,
  summarizeRecipients,
  toggleThreshold
} from './lib';

type Member = Parameters<typeof summarizeRecipients>[0]['members'][number];

let member = (id: string, name: string | null, email = `${id}@example.com`) =>
  ({ id, name, email }) as Member;

describe('thresholds', () => {
  it('sorts, dedupes and drops invalid values', () => {
    expect(sortThresholds([100, 50, 50, 0, 101, 12.5, 75])).toEqual([50, 75, 100]);
  });

  it('toggles a threshold', () => {
    expect(toggleThreshold([75, 100], 50)).toEqual([50, 75, 100]);
    expect(toggleThreshold([50, 75, 100], 75)).toEqual([50, 100]);
  });

  it('validates the list', () => {
    expect(getThresholdsError([])).toBe('Pick at least one threshold.');
    expect(getThresholdsError([10, 20, 30, 40, 50, 60])).toBe('At most 5 thresholds.');
    expect(getThresholdsError([0])).toBe('Thresholds are whole numbers from 1 to 100.');
    expect(getThresholdsError([75, 100])).toBeNull();
  });
});

describe('getRecipientsError', () => {
  it('requires admins or at least one member', () => {
    expect(getRecipientsError(false, [])).toBe('Pick at least one recipient.');
    expect(getRecipientsError(true, [])).toBeNull();
    expect(getRecipientsError(false, ['a'])).toBeNull();
  });

  it('caps members', () => {
    expect(
      getRecipientsError(
        true,
        Array.from({ length: 51 }, (_, i) => `${i}`)
      )
    ).toBe('At most 50 members.');
  });
});

describe('getSpendLimits', () => {
  it('keeps spend limits only', () => {
    expect(
      getSpendLimits([
        { id: 'a', metric: 'spend_usd' as const },
        { id: 'b', metric: 'requests' as const }
      ]).map(limit => limit.id)
    ).toEqual(['a']);
    expect(getSpendLimits(null)).toEqual([]);
  });
});

describe('formatSpendAlertTarget', () => {
  it('describes each scope', () => {
    expect(formatSpendAlertTarget({ scope: 'instance', token: null, consumer: null })).toBe(
      'Instance spend limit'
    );
    expect(
      formatSpendAlertTarget({
        scope: 'token',
        token: { id: 't', name: 'Support' },
        consumer: null
      })
    ).toBe('Token · Support');
    expect(
      formatSpendAlertTarget({
        scope: 'consumer',
        token: null,
        consumer: { id: 'c', name: '', email: 'acme@example.com' }
      } as any)
    ).toBe('Consumer · acme@example.com');
    expect(formatSpendAlertTarget({ scope: 'token', token: null, consumer: null })).toBe(
      'Token · Deleted token'
    );
  });
});

describe('formatLastTrigger', () => {
  it('handles never, pending and delivered triggers', () => {
    expect(formatLastTrigger(null)).toBe('Never');

    let createdAt = new Date('2026-11-21T12:00:00.000Z');
    expect(
      formatLastTrigger({ threshold: 75, usedUsd: 10, createdAt, deliveredAt: null }, 'en-US')
    ).toBe('Pending · 75%');
    expect(
      formatLastTrigger(
        { threshold: 75, usedUsd: 10, createdAt, deliveredAt: createdAt },
        'en-US'
      )
    ).toBe('Nov 21 · 75%');
  });
});

describe('summarizeRecipients', () => {
  it('lists admins first and counts the rest', () => {
    expect(
      summarizeRecipients({
        notifyAdmins: true,
        members: [member('a', 'Ada'), member('b', null), member('c', 'Cy')]
      })
    ).toEqual({ labels: ['All admins', 'Ada', 'b@example.com'], more: 1 });
  });
});

describe('countAlertsByLimit', () => {
  it('counts instance alerts per limit', () => {
    let limit = (id: string) => ({ id }) as any;
    let counts = countAlertsByLimit([
      { scope: 'instance', limit: limit('a') },
      { scope: 'instance', limit: limit('a') },
      { scope: 'token', limit: limit('a') },
      { scope: 'instance', limit: limit('b') }
    ]);

    expect(counts.get('a')).toBe(2);
    expect(counts.get('b')).toBe(1);
  });
});
