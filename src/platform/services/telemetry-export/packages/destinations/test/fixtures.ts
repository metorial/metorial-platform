import type { ExportRecord } from '@mtsrc/telemetry-export-spec';

export let legacyAuditLog = {
  id: 'aud_1',
  eventId: 'evt_1',
  resource: 'organization',
  action: 'update',
  organizationId: 'org_1',
  instanceId: undefined,
  organizationActorId: undefined,
  actor: undefined,
  context: { ip: '127.0.0.1', ua: 'vitest' },
  payload: { name: 'Acme' },
  previousAttributes: { name: 'Old Acme' },
  recordedAt: new Date('2026-08-13T10:00:00.000Z')
};

export let auditRecord = (
  auditLog: Record<string, unknown> = legacyAuditLog
): ExportRecord => {
  let attributes = JSON.parse(JSON.stringify(auditLog));

  return {
    id: attributes.id,
    source: 'audit_logs',
    type: `${attributes.resource}.${attributes.action}`,
    signal: 'log',
    timestamp: attributes.recordedAt,
    message: `${attributes.resource}.${attributes.action}`,
    organizationId: attributes.organizationId,
    sourceKey: '1',
    attributes
  };
};

export let genericRecord = (overrides: Partial<ExportRecord> = {}): ExportRecord => ({
  id: 'atr_1',
  source: 'agent_tracking',
  type: 'session.started',
  signal: 'log',
  timestamp: '2026-08-13T10:00:00.000Z',
  message: 'Session started',
  organizationId: 'org_1',
  projectId: 'proj_1',
  instanceId: 'ins_1',
  sourceKey: '5',
  attributes: { model: 'claude' },
  ...overrides
});
