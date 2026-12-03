import { setupClientIds, type SetupClient } from './setupClients';

type Counts = {
  trackedMembers: number | null;
  coveredMembers: number | null;
  membersWithGaps: number | null;
};

export type CoverageView =
  | { kind: 'detection_off' }
  | { kind: 'no_detections' }
  | { kind: 'withheld' }
  | { kind: 'members'; installed: number; sending: number; notSending: number };

export let coverageView = (coverage: {
  detectionEnabled: boolean;
  summary: Counts;
}): CoverageView => {
  let { trackedMembers, coveredMembers, membersWithGaps } = coverage.summary;

  if (!coverage.detectionEnabled) return { kind: 'detection_off' };
  if (trackedMembers === null || coveredMembers === null || membersWithGaps === null) {
    return { kind: 'withheld' };
  }
  if (!trackedMembers) return { kind: 'no_detections' };

  return {
    kind: 'members',
    installed: trackedMembers,
    sending: coveredMembers,
    notSending: membersWithGaps
  };
};

export let coverageEmptyText = (kind: 'detection_off' | 'no_detections') =>
  kind == 'detection_off'
    ? 'AI tool detection is off.'
    : 'No device runs Metorial Desktop with an AI tool yet.';

export let withheldText = (minGroupUsers: number | null) =>
  `Counts under ${minGroupUsers ?? 'the minimum'} members are hidden.`;

export let gapsTitle = (total: number) =>
  `Not Sending Usage · ${total.toLocaleString('en-US')}`;

export let gapsShownText = (shown: number, total: number) =>
  `Showing ${shown} of ${total.toLocaleString('en-US')}, most recently detected first.`;

export let coverageSetupClient = (toolKey: string): SetupClient =>
  setupClientIds.find(id => id == toolKey) ?? 'other';

export let formatReportedDay = (day: string) =>
  new Intl.DateTimeFormat('en', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  }).format(new Date(`${day}T00:00:00.000Z`));
