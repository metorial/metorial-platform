import { badRequestError, ServiceError } from '@lowerdeck/error';

export let maxThresholds = 5;
export let maxAlertMembers = 50;

export let isThresholdCrossed = (d: {
  threshold: number;
  usedUsd: number;
  limitUsd: number;
}) => d.usedUsd * 100 >= d.limitUsd * d.threshold;

// Only the highest newly crossed threshold notifies; lower ones are recorded as fired with it.
// A threshold added below one that already fired this window is recorded silently too.
export let pendingThresholds = (d: {
  thresholds: number[];
  usedUsd: number;
  limitUsd: number;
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

export let normalizeThresholds = (thresholds: number[]) => {
  let unique = [...new Set(thresholds)].sort((a, b) => a - b);

  if (!unique.length || unique.length > maxThresholds) {
    throw new ServiceError(
      badRequestError({
        message: `A spend alert needs between 1 and ${maxThresholds} thresholds.`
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

export let normalizeRecipients = (d: { notifyAdmins: boolean; memberRefs: string[] }) => {
  let memberRefs = [...new Set(d.memberRefs.map(ref => ref.trim()).filter(Boolean))];

  if (memberRefs.length > maxAlertMembers) {
    throw new ServiceError(
      badRequestError({
        message: `A spend alert can notify at most ${maxAlertMembers} members.`
      })
    );
  }

  if (!d.notifyAdmins && !memberRefs.length) {
    throw new ServiceError(
      badRequestError({
        message: 'A spend alert needs a recipient: notify admins, choose members, or both.'
      })
    );
  }

  return { notifyAdmins: d.notifyAdmins, memberRefs };
};
