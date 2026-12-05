import type {
  AuditTelemetryExportDestination,
  AuditTelemetryExportSource
} from '@metorial/fabric';
import type { TelemetryExportDestination, TelemetryExportSource } from './client';

export let toAuditDestination = (
  destination: TelemetryExportDestination
): AuditTelemetryExportDestination => ({
  id: destination.id,
  provider: destination.provider,
  name: destination.name,
  description: destination.description,
  status: destination.status,
  config: destination.config as Record<string, unknown>
});

export let toAuditSource = (source: TelemetryExportSource): AuditTelemetryExportSource => ({
  kind: source.kind,
  status: source.status,
  filter: source.filter as Record<string, unknown>,
  destinationIds: source.destinationIds
});
