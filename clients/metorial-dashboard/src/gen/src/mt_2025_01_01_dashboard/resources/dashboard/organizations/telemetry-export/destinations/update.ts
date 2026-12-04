import {
  createMapper,
  mapObject
} from '@metorial/util-resource-mapper/compact';

export type DashboardOrganizationsTelemetryExportDestinationsUpdateOutput = {
  object: 'organization.telemetry_export.destination';
  id: string;
  organizationId: string;
  provider: 'datadog' | 'splunk';
  name: string;
  description: string | null;
  status: 'active' | 'disabled';
  config: Record<string, any>;
  health: {
    status: 'healthy' | 'failing' | 'paused';
    lastErrorMessage: string | null;
    lastErrorAt: Date | null;
    lastDeliveredAt: Date | null;
  };
  sourceKinds: ('audit_logs' | 'agent_tracking' | 'ai_gateway')[];
  auditLogStreamId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export let mapDashboardOrganizationsTelemetryExportDestinationsUpdateOutput =
  /* @__PURE__ */ mapObject<DashboardOrganizationsTelemetryExportDestinationsUpdateOutput>(
    [
      'organization_id',
      [
        'health',
        0,
        [1, ['last_error_message', 'last_error_at', 'last_delivered_at']]
      ],
      'source_kinds',
      'audit_log_stream_id',
      'created_at',
      'updated_at'
    ],
    1
  );

export type DashboardOrganizationsTelemetryExportDestinationsUpdateBody = {
  name?: string | undefined;
  description?: string | null | undefined;
  status?: 'active' | 'disabled' | undefined;
  config?: Record<string, any> | undefined;
};

export let mapDashboardOrganizationsTelemetryExportDestinationsUpdateBody =
  /* @__PURE__ */ createMapper<DashboardOrganizationsTelemetryExportDestinationsUpdateBody>(
    0
  );
