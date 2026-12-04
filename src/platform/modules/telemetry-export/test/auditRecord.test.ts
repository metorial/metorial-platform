import { auditLogsSource } from '@mtsrc/telemetry-export-spec';
import { describe, expect, it } from 'vitest';
import { auditBatchIdempotencyKey, auditLogToExportRecord } from '../src/lib/auditRecord';

let auditLog = {
  id: 'aud_1',
  eventId: 'evt_1',
  resource: 'organization.member',
  action: 'create',
  organizationId: 'org_1',
  instanceId: 'ins_1',
  organizationActorId: 'oac_1',
  actor: { type: 'org_actor', id: 'oac_1', metadata: null, record: undefined },
  context: { ip: '127.0.0.1', ua: 'test' },
  payload: { name: 'Alex', count: 3 },
  previousAttributes: undefined,
  recordedAt: new Date('2026-08-13T10:00:00.000Z')
} as any;

let legacyDatadogEntry = (event: typeof auditLog) => ({
  message: `${event.resource}.${event.action}`,
  service: 'metorial',
  ddsource: 'metorial-audit-log',
  status: 'info',
  timestamp: event.recordedAt,
  audit_log: event
});

describe('auditLogToExportRecord', () => {
  it('maps an audit log onto an export record keyed by its oid', () => {
    let record = auditLogToExportRecord({ auditLog, auditLogOid: 42n, projectId: 'pro_1' });

    expect(record).toMatchObject({
      id: 'aud_1',
      type: 'organization.member.create',
      signal: 'log',
      timestamp: '2026-08-13T10:00:00.000Z',
      message: 'organization.member.create',
      organizationId: 'org_1',
      projectId: 'pro_1',
      instanceId: 'ins_1',
      sourceKey: '42'
    });
  });

  it('formats to the exact bytes the legacy Datadog stream sent', () => {
    let record = auditLogToExportRecord({ auditLog, auditLogOid: 42n });
    let formatted = auditLogsSource.datadog.format!({ ...record, source: 'audit_logs' });

    expect(JSON.stringify(formatted)).toBe(JSON.stringify(legacyDatadogEntry(auditLog)));
  });

  it('gives Splunk the audit log as the legacy stream serialized it', () => {
    let record = auditLogToExportRecord({ auditLog, auditLogOid: 42n });
    let event = auditLogsSource.splunk.event!({ ...record, source: 'audit_logs' });

    expect(JSON.stringify(event)).toBe(JSON.stringify(auditLog));
  });

  it('serializes bigint values in payloads as strings', () => {
    let record = auditLogToExportRecord({
      auditLog: { ...auditLog, payload: { oid: 12n } },
      auditLogOid: 1n
    });

    expect(record.attributes.payload).toEqual({ oid: '12' });
  });

  it('leaves the instance out of organization-level audit logs', () => {
    let record = auditLogToExportRecord({
      auditLog: { ...auditLog, instanceId: undefined },
      auditLogOid: 1n
    });

    expect(record.instanceId).toBeUndefined();
    expect(record.projectId).toBeUndefined();
  });
});

describe('auditBatchIdempotencyKey', () => {
  it('derives a stable key from the batch oid range', () => {
    expect(auditBatchIdempotencyKey(10n, 20n)).toBe('audit:10-20');
    expect(auditBatchIdempotencyKey(10n, 20n)).toBe(auditBatchIdempotencyKey(10n, 20n));
  });
});
