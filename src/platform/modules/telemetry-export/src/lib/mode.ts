import { conflictError, ServiceError } from '@lowerdeck/error';
import type { Organization } from '@metorial/db';
import { isTelemetryExportEnabled } from './client';

export type TelemetryExportMode = Organization['telemetryExportMode'];

export let getTelemetryExportMode = (
  organization: Pick<Organization, 'telemetryExportMode'>
): TelemetryExportMode =>
  isTelemetryExportEnabled() ? organization.telemetryExportMode : 'legacy';

export let usesTelemetryExport = (organization: Pick<Organization, 'telemetryExportMode'>) =>
  getTelemetryExportMode(organization) == 'telemetry_export';

export let assertUsesTelemetryExport = (
  organization: Pick<Organization, 'telemetryExportMode'>
) => {
  if (usesTelemetryExport(organization)) return;

  throw new ServiceError(
    conflictError({
      code: 'telemetry_export_not_enabled',
      message:
        'Data exports are not enabled for this organization yet. Manage audit log streams instead.'
    })
  );
};

export let assertUsesLegacyAuditLogStreams = (
  organization: Pick<Organization, 'telemetryExportMode'>
) => {
  if (!usesTelemetryExport(organization)) return;

  throw new ServiceError(
    conflictError({
      code: 'audit_log_streams_replaced',
      message:
        'Audit log streams were replaced by data exports for this organization. Manage data export destinations instead.'
    })
  );
};
