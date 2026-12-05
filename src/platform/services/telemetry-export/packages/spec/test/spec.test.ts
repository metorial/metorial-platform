import { describe, expect, it } from 'vitest';
import {
  auditLogsSource,
  availableSourceKinds,
  compareSourceKeys,
  type ExportRecord,
  exportSources,
  matchesSourceFilter,
  normalizeSourceFilter,
  sourceKinds
} from '../src';

let record = (overrides: Partial<ExportRecord> = {}): ExportRecord => ({
  id: 'rec_1',
  source: 'audit_logs',
  type: 'organization.update',
  signal: 'log',
  timestamp: '2026-08-13T10:00:00.000Z',
  message: 'organization.update',
  organizationId: 'org_1',
  sourceKey: '10',
  attributes: {},
  ...overrides
});

describe('source registry', () => {
  it('registers every source kind', () => {
    expect(Object.keys(exportSources).sort()).toEqual([...sourceKinds].sort());

    for (let kind of sourceKinds) expect(exportSources[kind].kind).toBe(kind);
  });

  it('only exposes audit logs for now', () => {
    expect(availableSourceKinds()).toEqual(['audit_logs']);
  });

  it('formats audit logs exactly like the legacy stream did', () => {
    let auditLog = { id: 'aud_1', resource: 'organization', action: 'update' };
    let formatted = auditLogsSource.datadog.format!(record({ attributes: auditLog }));

    expect(formatted).toEqual({
      message: 'organization.update',
      service: 'metorial',
      ddsource: 'metorial-audit-log',
      status: 'info',
      timestamp: '2026-08-13T10:00:00.000Z',
      audit_log: auditLog
    });
    expect(Object.keys(formatted)).toEqual([
      'message',
      'service',
      'ddsource',
      'status',
      'timestamp',
      'audit_log'
    ]);
    expect(auditLogsSource.splunk.event!(record({ attributes: auditLog }))).toBe(auditLog);
    expect(auditLogsSource.splunk.sourcetype).toBeUndefined();
  });
});

describe('compareSourceKeys', () => {
  it('compares numeric keys numerically', () => {
    expect(compareSourceKeys('9', '10')).toBe(-1);
    expect(compareSourceKeys('10', '9')).toBe(1);
    expect(compareSourceKeys('123456789012345678901', '123456789012345678901')).toBe(0);
  });

  it('compares other keys lexically', () => {
    expect(compareSourceKeys('a', 'b')).toBe(-1);
    expect(compareSourceKeys('b', '10')).toBe(1);
  });
});

describe('source filters', () => {
  it('matches everything without a filter', () => {
    expect(matchesSourceFilter(record(), null)).toBe(true);
    expect(matchesSourceFilter(record(), {})).toBe(true);
    expect(matchesSourceFilter(record(), { projectIds: [] })).toBe(true);
  });

  it('filters by type', () => {
    expect(matchesSourceFilter(record(), { types: ['organization.update'] })).toBe(true);
    expect(matchesSourceFilter(record(), { types: ['organization.create'] })).toBe(false);
  });

  it('requires a matching project or instance when those filters are set', () => {
    expect(matchesSourceFilter(record(), { projectIds: ['proj_1'] })).toBe(false);
    expect(
      matchesSourceFilter(record({ projectId: 'proj_1' }), { projectIds: ['proj_1'] })
    ).toBe(true);
    expect(
      matchesSourceFilter(record({ instanceId: 'ins_2' }), { instanceIds: ['ins_1'] })
    ).toBe(false);
  });

  it('normalizes empty and duplicate entries away', () => {
    expect(
      normalizeSourceFilter({ projectIds: [], instanceIds: ['a', 'a'], types: undefined })
    ).toEqual({ instanceIds: ['a'] });
    expect(normalizeSourceFilter(null)).toEqual({});
  });
});
