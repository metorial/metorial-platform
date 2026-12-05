import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardOrganizationsTelemetryExportDestinationsTestOutput = {
  object: 'organization.telemetry_export.destination_test';
  destinationId: string;
  success: boolean;
  error: {
    code: 'network_error' | 'provider_error' | 'http_error';
    message: string;
    httpStatusCode: number | null;
  } | null;
};

export let mapDashboardOrganizationsTelemetryExportDestinationsTestOutput =
  /* @__PURE__ */ mapObject<DashboardOrganizationsTelemetryExportDestinationsTestOutput>(
    ['destination_id', ['error', 0, [1, ['http_status_code']]]],
    1
  );
