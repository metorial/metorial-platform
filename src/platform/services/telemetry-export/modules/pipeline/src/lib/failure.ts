import type { DestinationErrorKind } from '@mtsrc/telemetry-export-destinations';

export let baseBackoffMs = 30_000;
export let maxBackoffMs = 15 * 60_000;
export let maxRetryAfterMs = 60 * 60_000;
export let permanentPauseAfterErrors = 5;
export let permanentPauseAfterMs = 60 * 60_000;
export let transientPauseAfterMs = 24 * 60 * 60_000;

export type FailureDecision = { action: 'pause' } | { action: 'retry'; nextAttemptAt: Date };

export let backoffMs = (consecutiveErrorCount: number, random = Math.random) => {
  let exponent = Math.max(0, consecutiveErrorCount - 1);
  let delay = Math.min(maxBackoffMs, baseBackoffMs * 2 ** Math.min(exponent, 20));
  let jitter = delay * 0.2 * (random() * 2 - 1);

  return Math.round(delay + jitter);
};

// Credentials and payload problems (`auth`, `invalid`) will not fix themselves, so they pause
// after a few attempts or an hour. Outages and throttling get a full day of backed-off retries.
export let decideFailure = (d: {
  kind: DestinationErrorKind;
  consecutiveErrorCount: number;
  failingSince: Date;
  retryAfterMs: number | null;
  now?: Date;
  random?: () => number;
}): FailureDecision => {
  let now = d.now ?? new Date();
  let failingForMs = now.getTime() - d.failingSince.getTime();
  let permanent = d.kind == 'auth' || d.kind == 'invalid';

  if (permanent) {
    if (
      d.consecutiveErrorCount >= permanentPauseAfterErrors ||
      failingForMs >= permanentPauseAfterMs
    ) {
      return { action: 'pause' };
    }
  } else if (failingForMs >= transientPauseAfterMs) {
    return { action: 'pause' };
  }

  let delay = backoffMs(d.consecutiveErrorCount, d.random);
  if (d.retryAfterMs !== null)
    delay = Math.max(delay, Math.min(d.retryAfterMs, maxRetryAfterMs));

  return { action: 'retry', nextAttemptAt: new Date(now.getTime() + delay) };
};
