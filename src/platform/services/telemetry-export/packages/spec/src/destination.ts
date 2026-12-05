export let destinationProviders = ['datadog', 'splunk'] as const;

export type DestinationProvider = (typeof destinationProviders)[number];

export let destinationStatuses = ['active', 'disabled'] as const;

export type DestinationStatus = (typeof destinationStatuses)[number];

export let sourceStatuses = ['active', 'inactive'] as const;

export type SourceStatus = (typeof sourceStatuses)[number];

export let targetHealthStates = ['healthy', 'failing', 'paused'] as const;

export type TargetHealth = (typeof targetHealthStates)[number];

export let exportEventTypes = [
  'destination_created',
  'destination_updated',
  'destination_enabled',
  'destination_disabled',
  'destination_resumed',
  'destination_migrated',
  'test_succeeded',
  'test_failed',
  'delivery_error',
  'delivery_paused',
  'delivery_recovered',
  'gap'
] as const;

export type ExportEventType = (typeof exportEventTypes)[number];
