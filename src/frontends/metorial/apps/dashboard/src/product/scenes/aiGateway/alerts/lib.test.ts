import { describe, expect, it } from 'vitest';
import { formatLimit } from '../common/format';
import {
  formatAlertLimit,
  formatAlertTarget,
  formatLastTrigger,
  getMembersError,
  getThresholdsError,
  sortThresholds,
  summarizeRecipients,
  toggleThreshold
} from './lib';

type Recipient = Parameters<typeof summarizeRecipients>[0]['recipients'][number];

let recipient = (id: string, name: string, email = `${id}@example.com`) =>
  ({ id, name, email, role: 'member' }) as Recipient;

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

describe('getMembersError', () => {
  it('allows no members and caps at 50', () => {
    expect(getMembersError([])).toBeNull();
    expect(getMembersError(Array.from({ length: 50 }, (_, i) => `${i}`))).toBeNull();
    expect(getMembersError(Array.from({ length: 51 }, (_, i) => `${i}`))).toBe(
      'At most 50 members.'
    );
  });
});

describe('formatAlertLimit', () => {
  it('prefixes the limit name when there is one', () => {
    let limit = { metric: 'requests', amount: 100, interval: '1h' } as const;

    expect(formatAlertLimit({ ...limit, name: null })).toBe(formatLimit(limit));
    expect(formatAlertLimit({ ...limit, name: 'Burst' })).toBe(
      `Burst · ${formatLimit(limit)}`
    );
  });
});

describe('formatAlertTarget', () => {
  it('describes each scope', () => {
    expect(formatAlertTarget({ scope: 'instance', token: null, consumer: null })).toBe(
      'Instance'
    );
    expect(
      formatAlertTarget({
        scope: 'token',
        token: { id: 't', name: 'Support' },
        consumer: null
      })
    ).toBe('Token · Support');
    expect(
      formatAlertTarget({
        scope: 'consumer',
        token: null,
        consumer: { id: 'c', name: '', email: 'acme@example.com' }
      } as any)
    ).toBe('Consumer · acme@example.com');
    expect(formatAlertTarget({ scope: 'token', token: null, consumer: null })).toBe(
      'Token · Deleted token'
    );
  });
});

describe('formatLastTrigger', () => {
  it('handles never, pending and delivered triggers', () => {
    expect(formatLastTrigger(null)).toBe('Never');

    let createdAt = new Date('2026-11-21T12:00:00.000Z');
    expect(
      formatLastTrigger({ threshold: 75, used: 10, createdAt, deliveredAt: null }, 'en-US')
    ).toBe('Pending · 75%');
    expect(
      formatLastTrigger(
        { threshold: 75, used: 10, createdAt, deliveredAt: createdAt },
        'en-US'
      )
    ).toBe('Nov 21 · 75%');
  });
});

describe('summarizeRecipients', () => {
  it('shows names and counts the rest', () => {
    expect(
      summarizeRecipients({
        recipients: [recipient('a', 'Ada'), recipient('b', ''), recipient('c', 'Cy')],
        recipientCount: 3
      })
    ).toEqual({ labels: ['Ada', 'b@example.com', 'Cy'], more: 0 });

    expect(
      summarizeRecipients({
        recipients: [recipient('a', 'Ada'), recipient('b', 'Bo')],
        recipientCount: 7
      })
    ).toEqual({ labels: ['Ada', 'Bo'], more: 5 });
  });
});
