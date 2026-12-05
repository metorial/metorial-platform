import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardOrganizationsTelemetryExportDestinationsEventsListOutput =
  {
    object: 'list';
    items: {
      object: 'organization.telemetry_export.event';
      id: string;
      destinationId: string;
      type:
        | 'destination_created'
        | 'destination_updated'
        | 'destination_enabled'
        | 'destination_disabled'
        | 'destination_resumed'
        | 'destination_migrated'
        | 'test_succeeded'
        | 'test_failed'
        | 'delivery_error'
        | 'delivery_paused'
        | 'delivery_recovered'
        | 'gap';
      message: string | null;
      details: Record<string, any> | null;
      sourceKind: 'audit_logs' | 'agent_tracking' | 'ai_gateway' | null;
      createdAt: Date;
    }[];
    pagination: {
      hasMoreBefore: boolean;
      hasMoreAfter: boolean;
      before?: string | undefined;
      after?: string | undefined;
    };
  };

export let mapDashboardOrganizationsTelemetryExportDestinationsEventsListOutput =
  /* @__PURE__ */ createMapper<DashboardOrganizationsTelemetryExportDestinationsEventsListOutput>(
    [7, [1, ['destination_id', 'source_kind', 'created_at']]],
    1
  );

export type DashboardOrganizationsTelemetryExportDestinationsEventsListQuery = {
  before?: string | undefined;
};

export let mapDashboardOrganizationsTelemetryExportDestinationsEventsListQuery =
  /* @__PURE__ */ createMapper<DashboardOrganizationsTelemetryExportDestinationsEventsListQuery>(
    0
  );
