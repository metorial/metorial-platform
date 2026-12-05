import { badRequestError, ServiceError } from '@lowerdeck/error';

export let maxThresholds = 5;

let minute = 60_000;

export let isThresholdCrossed = (d: { threshold: number; used: number; amount: number }) =>
  d.used * 100 >= d.amount * d.threshold;

// Only the highest newly crossed threshold notifies; lower ones are recorded as fired with it.
// A threshold added below one that already fired this window is recorded silently too.
export let pendingThresholds = (d: {
  thresholds: number[];
  used: number;
  amount: number;
  fired: number[];
}) => {
  let crossed = d.thresholds
    .filter(threshold => !d.fired.includes(threshold))
    .filter(threshold => isThresholdCrossed({ threshold, ...d }))
    .sort((a, b) => a - b);
  if (!crossed.length) return [];

  let highest = crossed[crossed.length - 1]!;
  let highestFired = Math.max(0, ...d.fired);

  return crossed.map(threshold => ({
    threshold,
    notified: threshold == highest && threshold > highestFired
  }));
};

// An alert far from its next threshold is looked at less often. Crossing needs at least the
// remaining distance in usage, so the delay never skips past a threshold by more than a few
// minutes of traffic.
export let nextEvaluationAt = (d: {
  now: number;
  windowEnd: number;
  thresholds: number[];
  fired: number[];
  used: number;
  amount: number;
}) => {
  let next = d.thresholds
    .filter(threshold => !d.fired.includes(threshold))
    .sort((a, b) => a - b)[0];
  if (next === undefined) return new Date(d.windowEnd);

  let distance = (d.amount * next - d.used * 100) / (d.amount * 100);
  let delay = distance > 0.25 ? 5 * minute : distance > 0.1 ? 2 * minute : minute;

  return new Date(Math.min(d.now + delay, d.windowEnd));
};

export let normalizeThresholds = (thresholds: number[]) => {
  let unique = [...new Set(thresholds)].sort((a, b) => a - b);

  if (!unique.length || unique.length > maxThresholds) {
    throw new ServiceError(
      badRequestError({
        message: `A limit alert needs between 1 and ${maxThresholds} thresholds.`
      })
    );
  }

  let invalid = unique.find(
    threshold => !Number.isInteger(threshold) || threshold < 1 || threshold > 100
  );
  if (invalid !== undefined) {
    throw new ServiceError(
      badRequestError({
        message: `The threshold ${invalid} is not a whole percentage between 1 and 100.`
      })
    );
  }

  return unique;
};
