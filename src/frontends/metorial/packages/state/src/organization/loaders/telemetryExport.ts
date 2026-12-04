import { createLoader } from '@metorial/data-hooks';
import { withAuth } from '../../user';

export type TelemetryExportProvider = 'datadog' | 'splunk';

export type TelemetryExportSourceKind = 'audit_logs' | 'agent_tracking' | 'ai_gateway';

export let telemetryExportDestinationsLoader = createLoader({
  name: 'telemetryExportDestinations',
  fetch: (i: { organizationId: string }) =>
    withAuth(sdk => sdk.telemetryExport.destinations.list(i.organizationId)),
  mutators: {
    create: (
      i: {
        provider: TelemetryExportProvider;
        name: string;
        description?: string;
        config: Record<string, any>;
      },
      { input: { organizationId } }
    ) =>
      withAuth(sdk =>
        sdk.telemetryExport.destinations.create(organizationId, {
          provider: i.provider,
          name: i.name,
          description: i.description,
          config: i.config
        })
      )
  }
});

export let useTelemetryExportDestinations = (organizationId: string | null | undefined) => {
  let destinations = telemetryExportDestinationsLoader.use(
    organizationId ? { organizationId } : null
  );

  return {
    ...destinations,
    createMutator: destinations.useMutator('create')
  };
};

export let telemetryExportDestinationLoader = createLoader({
  name: 'telemetryExportDestination',
  parents: [telemetryExportDestinationsLoader],
  fetch: (i: { organizationId: string; destinationId: string }) =>
    withAuth(sdk => sdk.telemetryExport.destinations.get(i.organizationId, i.destinationId)),
  mutators: {
    update: (
      i: {
        name?: string;
        description?: string | null;
        status?: 'active' | 'disabled';
        config?: Record<string, any>;
      },
      { input: { organizationId, destinationId } }
    ) =>
      withAuth(sdk =>
        sdk.telemetryExport.destinations.update(organizationId, destinationId, {
          name: i.name,
          description: i.description,
          status: i.status,
          config: i.config
        })
      ),

    resume: (_: {}, { input: { organizationId, destinationId } }) =>
      withAuth(sdk => sdk.telemetryExport.destinations.resume(organizationId, destinationId)),

    test: (_: {}, { input: { organizationId, destinationId } }) =>
      withAuth(sdk => sdk.telemetryExport.destinations.test(organizationId, destinationId)),

    delete: (_: {}, { input: { organizationId, destinationId } }) =>
      withAuth(sdk => sdk.telemetryExport.destinations.delete(organizationId, destinationId))
  }
});

export let useTelemetryExportDestination = (
  organizationId: string | null | undefined,
  destinationId: string | null | undefined
) => {
  let destination = telemetryExportDestinationLoader.use(
    organizationId && destinationId ? { organizationId, destinationId } : null
  );

  return {
    ...destination,
    updateMutator: destination.useMutator('update'),
    resumeMutator: destination.useMutator('resume'),
    testMutator: destination.useMutator('test'),
    deleteMutator: destination.useMutator('delete')
  };
};

export let telemetryExportDestinationEventsLoader = createLoader({
  name: 'telemetryExportDestinationEvents',
  parents: [telemetryExportDestinationLoader],
  fetch: (i: { organizationId: string; destinationId: string; before?: string }) =>
    withAuth(sdk =>
      sdk.telemetryExport.destinations.events.list(i.organizationId, i.destinationId, {
        before: i.before
      })
    ),
  mutators: {}
});

export let useTelemetryExportDestinationEvents = (
  organizationId: string | null | undefined,
  destinationId: string | null | undefined,
  before?: string
) =>
  telemetryExportDestinationEventsLoader.use(
    organizationId && destinationId ? { organizationId, destinationId, before } : null
  );

export let telemetryExportSourcesLoader = createLoader({
  name: 'telemetryExportSources',
  parents: [telemetryExportDestinationsLoader],
  fetch: (i: { organizationId: string }) =>
    withAuth(sdk => sdk.telemetryExport.sources.list(i.organizationId)),
  mutators: {
    update: (
      i: {
        kind: TelemetryExportSourceKind;
        status?: 'active' | 'inactive';
        destinationIds?: string[];
        filter?: { projectIds?: string[]; instanceIds?: string[]; types?: string[] };
      },
      { input: { organizationId } }
    ) =>
      withAuth(sdk =>
        sdk.telemetryExport.sources.update(organizationId, i.kind, {
          status: i.status,
          destinationIds: i.destinationIds,
          filter: i.filter
        })
      )
  }
});

export let useTelemetryExportSources = (organizationId: string | null | undefined) => {
  let sources = telemetryExportSourcesLoader.use(organizationId ? { organizationId } : null);

  return {
    ...sources,
    updateMutator: sources.useMutator('update')
  };
};
