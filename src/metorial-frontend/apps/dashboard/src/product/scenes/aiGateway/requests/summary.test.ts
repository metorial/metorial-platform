import { describe, expect, it } from 'vitest';
import {
  formatCacheTtl,
  getTimingBreakdown,
  guardrailBadges,
  servedModelSlug
} from './summary';

let at = (offsetMs: number) => new Date(Date.UTC(2026, 10, 24, 8, 0, 0) + offsetMs);

describe('getTimingBreakdown', () => {
  it('splits a streamed request into gateway, waiting and generating', () => {
    let breakdown = getTimingBreakdown(
      {
        receivedAt: at(0),
        upstreamStartedAt: at(20),
        firstTokenAt: at(420),
        completedAt: at(2420),
        totalMs: 2420,
        upstreamMs: 2400,
        timeToFirstTokenMs: 400
      },
      500
    );

    expect(breakdown.upstream).toBe(true);
    expect(breakdown.segments.map(segment => [segment.id, segment.ms])).toEqual([
      ['gateway', 20],
      ['waiting', 400],
      ['generating', 2000]
    ]);
    expect(breakdown.offsets).toEqual({
      upstreamMs: 20,
      firstTokenMs: 420,
      completedMs: 2420
    });
    expect(breakdown.tokensPerSecond).toBe(250);
  });

  it('uses one waiting segment without a first token', () => {
    let breakdown = getTimingBreakdown({
      receivedAt: at(0),
      upstreamStartedAt: at(10),
      firstTokenAt: null,
      completedAt: at(310),
      totalMs: 310,
      upstreamMs: 300,
      timeToFirstTokenMs: null
    });

    expect(breakdown.segments.map(segment => segment.id)).toEqual(['gateway', 'waiting']);
    expect(breakdown.tokensPerSecond).toBeNull();
  });

  it('marks requests that never reached a provider', () => {
    let breakdown = getTimingBreakdown({
      receivedAt: at(0),
      upstreamStartedAt: null,
      firstTokenAt: null,
      completedAt: at(21),
      totalMs: 21,
      upstreamMs: null,
      timeToFirstTokenMs: null
    });

    expect(breakdown.upstream).toBe(false);
    expect(breakdown.segments).toEqual([]);
    expect(breakdown.totalMs).toBe(21);
  });
});

describe('servedModelSlug', () => {
  it('falls back to the requested model', () => {
    expect(servedModelSlug({ model: null, requestedModel: 'smart-router' })).toBe(
      'smart-router'
    );
    expect(
      servedModelSlug({
        model: { id: null, slug: 'openai/gpt-5', labSlug: 'openai' },
        requestedModel: 'smart-router'
      })
    ).toBe('openai/gpt-5');
  });
});

describe('guardrailBadges', () => {
  it('shows blocked alone, otherwise redact and flag', () => {
    expect(guardrailBadges(null)).toEqual([]);
    expect(guardrailBadges({ blocked: true, matches: [], truncated: false })).toEqual([
      'block'
    ]);
    expect(
      guardrailBadges({
        blocked: false,
        truncated: false,
        matches: [
          { check: 'pii', type: 'email', direction: 'input', action: 'flag', count: 1 },
          { check: 'secrets', type: 'aws', direction: 'input', action: 'redact', count: 2 }
        ]
      })
    ).toEqual(['redact', 'flag']);
  });
});

describe('formatCacheTtl', () => {
  it('reads cache write lifetimes', () => {
    expect(formatCacheTtl(null)).toBe('Default lifetime');
    expect(formatCacheTtl('5m')).toBe('5 minutes');
    expect(formatCacheTtl('1h')).toBe('1 hour');
    expect(formatCacheTtl('weird')).toBe('weird');
  });
});
