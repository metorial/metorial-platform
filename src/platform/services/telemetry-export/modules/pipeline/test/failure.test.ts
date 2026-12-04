import { describe, expect, it } from 'vitest';
import {
  backoffMs,
  baseBackoffMs,
  decideFailure,
  maxBackoffMs,
  maxRetryAfterMs
} from '../src/lib/failure';

let now = new Date('2026-08-13T10:00:00Z');
let minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000);
let noJitter = () => 0.5;

describe('backoffMs', () => {
  it('doubles per consecutive error up to the cap', () => {
    expect(backoffMs(1, noJitter)).toBe(baseBackoffMs);
    expect(backoffMs(2, noJitter)).toBe(baseBackoffMs * 2);
    expect(backoffMs(3, noJitter)).toBe(baseBackoffMs * 4);
    expect(backoffMs(50, noJitter)).toBe(maxBackoffMs);
  });

  it('jitters by at most 20 percent', () => {
    expect(backoffMs(1, () => 0)).toBe(baseBackoffMs * 0.8);
    expect(backoffMs(1, () => 1)).toBe(baseBackoffMs * 1.2);
  });
});

describe('decideFailure', () => {
  it('retries a fresh auth failure with backoff', () => {
    let decision = decideFailure({
      kind: 'auth',
      consecutiveErrorCount: 1,
      failingSince: now,
      retryAfterMs: null,
      now,
      random: noJitter
    });

    expect(decision).toEqual({
      action: 'retry',
      nextAttemptAt: new Date(now.getTime() + baseBackoffMs)
    });
  });

  it('pauses auth and invalid failures after five attempts or an hour', () => {
    for (let kind of ['auth', 'invalid'] as const) {
      expect(
        decideFailure({
          kind,
          consecutiveErrorCount: 5,
          failingSince: now,
          retryAfterMs: null,
          now
        })
      ).toEqual({ action: 'pause' });
      expect(
        decideFailure({
          kind,
          consecutiveErrorCount: 2,
          failingSince: minutesAgo(61),
          retryAfterMs: null,
          now
        })
      ).toEqual({ action: 'pause' });
    }
  });

  it('keeps retrying transient failures for a day before pausing', () => {
    expect(
      decideFailure({
        kind: 'transient',
        consecutiveErrorCount: 100,
        failingSince: minutesAgo(23 * 60),
        retryAfterMs: null,
        now
      }).action
    ).toBe('retry');
    expect(
      decideFailure({
        kind: 'rate_limited',
        consecutiveErrorCount: 3,
        failingSince: minutesAgo(24 * 60),
        retryAfterMs: null,
        now
      })
    ).toEqual({ action: 'pause' });
  });

  it('waits at least as long as Retry-After asks, capped at an hour', () => {
    let longer = decideFailure({
      kind: 'rate_limited',
      consecutiveErrorCount: 1,
      failingSince: now,
      retryAfterMs: 120_000,
      now,
      random: noJitter
    });
    expect(longer).toEqual({
      action: 'retry',
      nextAttemptAt: new Date(now.getTime() + 120_000)
    });

    let capped = decideFailure({
      kind: 'rate_limited',
      consecutiveErrorCount: 1,
      failingSince: now,
      retryAfterMs: 10 * maxRetryAfterMs,
      now,
      random: noJitter
    });
    expect(capped).toEqual({
      action: 'retry',
      nextAttemptAt: new Date(now.getTime() + maxRetryAfterMs)
    });

    let shorter = decideFailure({
      kind: 'rate_limited',
      consecutiveErrorCount: 1,
      failingSince: now,
      retryAfterMs: 1_000,
      now,
      random: noJitter
    });
    expect(shorter).toEqual({
      action: 'retry',
      nextAttemptAt: new Date(now.getTime() + baseBackoffMs)
    });
  });
});
