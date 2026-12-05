import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementOrganizationTelemetryExportDestinationsTestOutput = {
  object: 'organization.telemetry_export.destination_test';
  destinationId: string;
  success: boolean;
  error: {
    code: 'network_error' | 'provider_error' | 'http_error';
    message: string;
    httpStatusCode: number | null;
  } | null;
};

export let mapManagementOrganizationTelemetryExportDestinationsTestOutput =
  /* @__PURE__ */ mapObject<ManagementOrganizationTelemetryExportDestinationsTestOutput>(
    ['destination_id', ['error', 0, [1, ['http_status_code']]]],
    1
  );
