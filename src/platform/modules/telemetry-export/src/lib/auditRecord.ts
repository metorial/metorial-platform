import type { AuditLog } from '@metorial/module-audit-log';
import type { ExportRecordInput } from '@mtsrc/telemetry-export-spec';

// Records carry the audit log exactly as the legacy streams serialized it, so downstream parsers
// keep working after an organization moves to telemetry export.
let toJson = (value: unknown) =>
  JSON.parse(
    JSON.stringify(value, (_key, nested) =>
      typeof nested == 'bigint' ? nested.toString() : nested
    )
  ) as Record<string, unknown>;

export let auditLogToExportRecord = (d: {
  auditLog: AuditLog;
  auditLogOid: bigint;
  projectId?: string;
}): ExportRecordInput => ({
  id: d.auditLog.id,
  type: `${d.auditLog.resource}.${d.auditLog.action}`,
  signal: 'log',
  timestamp: d.auditLog.recordedAt.toISOString(),
  message: `${d.auditLog.resource}.${d.auditLog.action}`,
  organizationId: d.auditLog.organizationId,
  projectId: d.projectId,
  instanceId: d.auditLog.instanceId,
  sourceKey: d.auditLogOid.toString(),
  attributes: toJson(d.auditLog)
});

export let auditBatchIdempotencyKey = (firstOid: bigint, lastOid: bigint) =>
  `audit:${firstOid}-${lastOid}`;
