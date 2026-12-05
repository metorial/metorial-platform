import { createSystemAuditScope } from '@metorial/audit-scope';
import {
  Fabric,
  type AuditTelemetryExportDestination,
  type AuditTelemetryExportSource,
  type FabricEvents
} from '@metorial/fabric';
import { auditTrackerService } from '@metorial/module-audit-tracker';
import { recordAuditEventAfterCommit } from './record';

let destinationPayload = (destination: AuditTelemetryExportDestination) => ({
  id: destination.id,
  provider: destination.provider,
  name: destination.name,
  description: destination.description,
  status: destination.status,
  configRedacted: destination.config
});

let sourcePayload = (source: AuditTelemetryExportSource) => ({
  kind: source.kind,
  status: source.status,
  filter: source.filter,
  destinationIds: source.destinationIds
});

export let recordTelemetryExportDestinationCreated = async (
  event: FabricEvents['organization.telemetry_export.destination.created:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'telemetry_export_destination',
      'create',
      { payload: destinationPayload(event.destination), recordedAt }
    );
  });
};

export let recordTelemetryExportDestinationUpdated = async (
  event: FabricEvents['organization.telemetry_export.destination.updated:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'telemetry_export_destination',
      'update',
      {
        payload: destinationPayload(event.destination),
        previousPayload: destinationPayload(event.previousDestination),
        recordedAt
      }
    );
  });
};

export let recordTelemetryExportDestinationDeleted = async (
  event: FabricEvents['organization.telemetry_export.destination.deleted:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'telemetry_export_destination',
      'delete',
      { payload: destinationPayload(event.destination), recordedAt }
    );
  });
};

export let recordTelemetryExportDestinationResumed = async (
  event: FabricEvents['organization.telemetry_export.destination.resumed:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'telemetry_export_destination',
      'resume',
      { payload: destinationPayload(event.destination), recordedAt }
    );
  });
};

export let recordTelemetryExportSourceUpdated = async (
  event: FabricEvents['organization.telemetry_export.source.updated:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'telemetry_export_source',
      'update',
      {
        payload: sourcePayload(event.source),
        previousPayload: sourcePayload(event.previousSource),
        recordedAt
      }
    );
  });
};

export let recordTelemetryExportMigrated = async (
  event: FabricEvents['organization.telemetry_export.migrated:after']
) => {
  let auditScope = createSystemAuditScope({
    organization: event.organization,
    job: 'data_export_migration'
  });

  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(auditScope, 'telemetry_export', 'migrate', {
      payload: {
        auditLogStreamIds: event.auditLogStreamIds,
        destinationIds: event.destinationIds
      },
      recordedAt
    });
  });
};

Fabric.listen(
  'organization.telemetry_export.destination.created:after',
  recordTelemetryExportDestinationCreated
);

Fabric.listen(
  'organization.telemetry_export.destination.updated:after',
  recordTelemetryExportDestinationUpdated
);

Fabric.listen(
  'organization.telemetry_export.destination.deleted:after',
  recordTelemetryExportDestinationDeleted
);

Fabric.listen(
  'organization.telemetry_export.destination.resumed:after',
  recordTelemetryExportDestinationResumed
);

Fabric.listen(
  'organization.telemetry_export.source.updated:after',
  recordTelemetryExportSourceUpdated
);

Fabric.listen('organization.telemetry_export.migrated:after', recordTelemetryExportMigrated);
