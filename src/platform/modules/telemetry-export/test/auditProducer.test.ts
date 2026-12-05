import { notFoundError, ServiceError } from '@lowerdeck/error';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  telemetryExport: {
    source: { get: vi.fn() },
    ingest: { push: vi.fn() },
    scope: {
      upsertOrganization: vi.fn(),
      upsertProject: vi.fn(),
      upsertInstance: vi.fn()
    }
  },
  enabled: { value: true },
  queryRaw: vi.fn(),
  updateCursor: vi.fn(),
  findOrganization: vi.fn(),
  findAuditLog: vi.fn(),
  listForExport: vi.fn()
}));

vi.mock('@metorial/db', () => ({
  db: {
    $queryRaw: mocks.queryRaw,
    auditLogExportCursor: { updateMany: mocks.updateCursor },
    organization: { findUnique: mocks.findOrganization },
    auditLog: { findFirst: mocks.findAuditLog }
  },
  withTransaction: async (fn: () => unknown) => await fn()
}));

vi.mock('@metorial/lock', () => ({
  createLock: () => ({ usingLock: async (_key: string, fn: () => unknown) => await fn() })
}));

vi.mock('@metorial/module-audit-log', () => ({
  auditLogService: { listAuditLogsForExport: mocks.listForExport }
}));

vi.mock('../src/lib/client', () => ({
  getTelemetryExport: () => (mocks.enabled.value ? mocks.telemetryExport : null),
  isTelemetryExportEnabled: () => mocks.enabled.value
}));

import { pushAuditLogs } from '../src/internal/auditProducer';

let organization = {
  oid: 1n,
  id: 'org_1',
  name: 'Acme',
  status: 'active',
  telemetryExportMode: 'telemetry_export'
};
let project = { id: 'pro_1', name: 'Production', status: 'active' };
let activeInstance = { id: 'ins_1', name: 'Default', status: 'active', project };
let deletedInstance = { id: 'ins_2', name: 'Old', status: 'deleted', project };

let row = (oid: bigint, instance: typeof activeInstance | null = null) => ({
  oid,
  instance,
  auditLog: {
    id: `aud_${oid}`,
    resource: 'organization',
    action: 'update',
    organizationId: 'org_1',
    instanceId: instance?.id,
    context: { ip: null, ua: null },
    recordedAt: new Date('2026-08-13T10:00:00.000Z')
  }
});

let cursor = (lastAuditLogOid: bigint | null, revision = 3n) => [
  { lastAuditLogOid, revision, createdAt: new Date('2026-08-13T12:00:00.000Z') }
];

describe('pushAuditLogs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.enabled.value = true;
    mocks.findOrganization.mockResolvedValue(organization);
    mocks.telemetryExport.source.get.mockResolvedValue({
      status: 'active',
      destinationIds: ['txds_1']
    });
    mocks.telemetryExport.ingest.push.mockResolvedValue({ status: 'accepted', seq: '1' });
    mocks.updateCursor.mockResolvedValue({ count: 1 });
    mocks.queryRaw.mockResolvedValue(cursor(10n));
  });

  it('does nothing while the service is not configured', async () => {
    mocks.enabled.value = false;

    expect(await pushAuditLogs({ organizationOid: 1n })).toBe('disabled');
    expect(mocks.findOrganization).not.toHaveBeenCalled();
  });

  it('skips organizations that still use legacy streams', async () => {
    mocks.findOrganization.mockResolvedValue({
      ...organization,
      telemetryExportMode: 'legacy'
    });

    expect(await pushAuditLogs({ organizationOid: 1n })).toBe('skipped');
    expect(mocks.telemetryExport.ingest.push).not.toHaveBeenCalled();
  });

  it('skips a queued push for a deleted organization', async () => {
    mocks.findOrganization.mockResolvedValue({ ...organization, status: 'deleted' });

    expect(await pushAuditLogs({ organizationOid: 1n })).toBe('skipped');
    expect(mocks.telemetryExport.source.get).not.toHaveBeenCalled();
    expect(mocks.telemetryExport.scope.upsertOrganization).not.toHaveBeenCalled();
    expect(mocks.updateCursor).not.toHaveBeenCalled();
  });

  it('syncs a missing organization scope and rechecks subscriptions before moving the cursor', async () => {
    mocks.telemetryExport.source.get.mockRejectedValueOnce(
      new ServiceError(notFoundError('organization'))
    );
    mocks.listForExport.mockResolvedValue([row(11n)]);

    expect(await pushAuditLogs({ organizationOid: 1n })).toBe('idle');

    let upsert = mocks.telemetryExport.scope.upsertOrganization;
    let get = mocks.telemetryExport.source.get;
    expect(upsert).toHaveBeenCalledExactlyOnceWith({ ref: 'org_1', name: 'Acme' });
    expect(get).toHaveBeenCalledTimes(2);
    expect(upsert.mock.invocationCallOrder[0]).toBeLessThan(get.mock.invocationCallOrder[1]!);
    expect(mocks.telemetryExport.ingest.push).toHaveBeenCalledTimes(1);
    expect(mocks.updateCursor).toHaveBeenCalledWith(
      expect.objectContaining({ data: { lastAuditLogOid: 11n } })
    );
  });

  it.each(['source', 'organization'])(
    'keeps the cursor if the %s lookup still fails',
    async entity => {
      let error = new ServiceError(notFoundError(entity));
      mocks.telemetryExport.source.get.mockRejectedValue(error);

      await expect(pushAuditLogs({ organizationOid: 1n })).rejects.toBe(error);
      expect(mocks.telemetryExport.scope.upsertOrganization).toHaveBeenCalledTimes(
        entity == 'organization' ? 1 : 0
      );
      expect(mocks.updateCursor).not.toHaveBeenCalled();
    }
  );

  it('pushes the next page after the cursor and advances it', async () => {
    mocks.listForExport.mockResolvedValue([row(11n), row(12n)]);

    expect(await pushAuditLogs({ organizationOid: 1n })).toBe('idle');

    expect(mocks.listForExport).toHaveBeenCalledWith({
      organizationOid: 1n,
      recordedAtGte: new Date(0),
      afterOid: 10n,
      limit: 500
    });
    expect(mocks.telemetryExport.ingest.push).toHaveBeenCalledWith({
      organizationId: 'org_1',
      source: 'audit_logs',
      idempotencyKey: 'audit:11-12',
      records: [
        expect.objectContaining({ id: 'aud_11', sourceKey: '11' }),
        expect.objectContaining({ id: 'aud_12', sourceKey: '12' })
      ]
    });
    expect(mocks.updateCursor).toHaveBeenCalledWith({
      where: { organizationOid: 1n, lastAuditLogOid: 10n },
      data: { lastAuditLogOid: 12n }
    });
    expect(mocks.updateCursor).toHaveBeenCalledWith({
      where: { organizationOid: 1n, processedRevision: { lt: 3n } },
      data: { processedRevision: 3n }
    });
  });

  it('only looks back a day for a cursor that never exported anything', async () => {
    mocks.queryRaw.mockResolvedValue(cursor(null));
    mocks.listForExport.mockResolvedValue([]);

    await pushAuditLogs({ organizationOid: 1n });

    expect(mocks.listForExport).toHaveBeenCalledWith(
      expect.objectContaining({
        afterOid: null,
        recordedAtGte: new Date('2026-08-12T12:00:00.000Z')
      })
    );
  });

  it('syncs the scope of active instances and strips deleted ones from records', async () => {
    mocks.listForExport.mockResolvedValue([
      row(11n, activeInstance),
      row(12n, deletedInstance as any),
      row(13n, activeInstance)
    ]);

    await pushAuditLogs({ organizationOid: 1n });

    expect(mocks.telemetryExport.scope.upsertInstance).toHaveBeenCalledTimes(1);
    expect(mocks.telemetryExport.scope.upsertInstance).toHaveBeenCalledWith({
      organizationId: 'org_1',
      projectRef: 'pro_1',
      ref: 'ins_1',
      name: 'Default'
    });

    let records = mocks.telemetryExport.ingest.push.mock.calls[0]![0].records;
    expect(records[0]).toMatchObject({ instanceId: 'ins_1', projectId: 'pro_1' });
    expect(records[1].instanceId).toBeUndefined();
    expect(records[1].projectId).toBeUndefined();
    expect(records[1].attributes.instanceId).toBe('ins_2');
  });

  it('still advances the cursor when nobody subscribes by the time of the push', async () => {
    mocks.listForExport.mockResolvedValue([row(11n)]);
    mocks.telemetryExport.ingest.push.mockResolvedValue({
      status: 'no_subscribers',
      seq: null
    });

    await pushAuditLogs({ organizationOid: 1n });

    expect(mocks.updateCursor).toHaveBeenCalledWith(
      expect.objectContaining({ data: { lastAuditLogOid: 11n } })
    );
  });

  it('keeps the cursor and revision when the push fails', async () => {
    mocks.listForExport.mockResolvedValue([row(11n)]);
    mocks.telemetryExport.ingest.push.mockRejectedValue(new Error('unavailable'));

    await expect(pushAuditLogs({ organizationOid: 1n })).rejects.toThrow('unavailable');
    expect(mocks.updateCursor).not.toHaveBeenCalled();
  });

  it('reports more work after a full run of full pages without marking it processed', async () => {
    let fullPage = Array.from({ length: 500 }, (_, index) => row(BigInt(index + 11)));
    mocks.listForExport.mockResolvedValue(fullPage);

    expect(await pushAuditLogs({ organizationOid: 1n })).toBe('more');

    expect(mocks.telemetryExport.ingest.push).toHaveBeenCalledTimes(10);
    expect(mocks.updateCursor).not.toHaveBeenCalledWith(
      expect.objectContaining({ data: { processedRevision: 3n } })
    );
  });

  it('jumps to the newest audit log without reading anything when nobody subscribes', async () => {
    mocks.telemetryExport.source.get.mockResolvedValue({
      status: 'inactive',
      destinationIds: []
    });
    mocks.findAuditLog.mockResolvedValue({ oid: 99n });

    expect(await pushAuditLogs({ organizationOid: 1n })).toBe('idle');

    expect(mocks.listForExport).not.toHaveBeenCalled();
    expect(mocks.telemetryExport.ingest.push).not.toHaveBeenCalled();
    expect(mocks.findAuditLog).toHaveBeenCalledWith({
      where: { organizationOid: 1n, oid: { gt: 10n } },
      orderBy: { oid: 'desc' },
      select: { oid: true }
    });
    expect(mocks.updateCursor).toHaveBeenCalledWith({
      where: { organizationOid: 1n, lastAuditLogOid: 10n },
      data: { lastAuditLogOid: 99n }
    });
    expect(mocks.updateCursor).toHaveBeenCalledWith({
      where: { organizationOid: 1n, processedRevision: { lt: 3n } },
      data: { processedRevision: 3n }
    });
  });

  it('treats an active source without destinations as unsubscribed', async () => {
    mocks.telemetryExport.source.get.mockResolvedValue({
      status: 'active',
      destinationIds: []
    });
    mocks.findAuditLog.mockResolvedValue(null);

    await pushAuditLogs({ organizationOid: 1n });

    expect(mocks.listForExport).not.toHaveBeenCalled();
    expect(mocks.updateCursor).toHaveBeenCalledTimes(1);
  });
});
