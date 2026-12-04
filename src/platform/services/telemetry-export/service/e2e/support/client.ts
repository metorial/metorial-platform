import { rpc } from '@metorial/e2e/api';
import { e2eEndpoint } from '@metorial/e2e/env';
import type { TelemetryExportClient } from '@mtsrc/telemetry-export-api-internal';

export let telemetryExport = rpc<TelemetryExportClient>(
  `${e2eEndpoint('@mtsrc/telemetry-export-service', 'api')}/metorial-telemetry-export`
);
