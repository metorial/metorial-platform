import { setupClientIds, type SetupClient } from './setupClients';

export let coverageSetupClient = (toolKey: string): SetupClient =>
  setupClientIds.find(id => id == toolKey) ?? 'other';

export let coveredShare = (summary: {
  trackedMembers: number | null;
  coveredMembers: number | null;
}) =>
  summary.trackedMembers && summary.coveredMembers !== null
    ? summary.coveredMembers / summary.trackedMembers
    : null;

export let formatShare = (share: number | null) =>
  share === null ? '—' : `${Math.round(share * 100)}%`;

export let formatReportedDay = (day: string) =>
  new Intl.DateTimeFormat('en', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  }).format(new Date(`${day}T00:00:00.000Z`));

export let coverageUnitText =
  'Counts are members. A member is covered for a tool when usage from it arrived for them in this range, from any device or ingestion key.';

export let withheldText = (minGroupUsers: number | null) =>
  `Hidden: groups under ${minGroupUsers ?? 'the minimum'} members are not shown while individuals are hidden.`;

export let coverageEmptyText = (coverage: { detectionEnabled: boolean }) =>
  coverage.detectionEnabled
    ? 'Metorial Desktop has not found an AI coding tool on any device yet, and no tool reported usage in this range.'
    : 'AI tool detection is off for this instance, so there is nothing to compare usage against. Once it is on in the device settings, Metorial Desktop reports the AI tools it finds on each device.';

export let gapsEmptyText = (summary: { trackedMembers: number | null }) =>
  summary.trackedMembers
    ? 'Every member with a tool that Agent Usage tracks sent usage from it in this range.'
    : 'No tool that Agent Usage tracks has been detected on a device yet.';
