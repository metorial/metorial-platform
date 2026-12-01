import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findUnique: vi.fn(),
  upsert: vi.fn(),
  update: vi.fn(),
  start: vi.fn()
}));

vi.mock('@mtsrc/slates-hub-db/db', () => ({
  db: {
    tenant: {
      findFirst: mocks.findFirst,
      findUnique: mocks.findUnique,
      upsert: mocks.upsert,
      update: mocks.update
    }
  }
}));

vi.mock('@mtsrc/slates-hub-db/id', () => ({ getId: () => ({ oid: 1n, id: 'shtn_new' }) }));

vi.mock('../queues/purge', () => ({ tenantPurgeJob: { start: mocks.start } }));

mocks.findUnique.mockResolvedValue(null);
mocks.upsert.mockResolvedValue({ oid: 0n, id: 'shtn_global' });

let { tenantService } = await import('./tenant');

let tenant = (overrides: Record<string, unknown> = {}) => ({
  oid: 10n,
  id: 'shtn_1',
  identifier: 'mte-pro-10',
  status: 'active',
  deletedAt: null,
  purgeStartedAt: null,
  purgedAt: null,
  ...overrides
});

describe('tenantService lifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.update.mockImplementation(async ({ data }) => ({ ...tenant(), ...data }));
  });

  it('refuses to upsert a deleted identifier', async () => {
    mocks.findUnique.mockResolvedValueOnce({ status: 'deleted' });

    await expect(
      tenantService.upsertTenant({ input: { name: 'x', identifier: 'mte-pro-10' } })
    ).rejects.toMatchObject({ data: { code: 'tenant_deleted' } });
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it('rejects suspended and deleted tenants for normal lookups', async () => {
    mocks.findFirst.mockResolvedValueOnce(tenant({ status: 'suspended' }));
    await expect(tenantService.getTenantById({ id: 'shtn_1' })).rejects.toMatchObject({
      data: { code: 'tenant_suspended' }
    });

    mocks.findFirst.mockResolvedValueOnce(tenant({ status: 'deleted' }));
    await expect(tenantService.getTenantById({ id: 'shtn_1' })).rejects.toMatchObject({
      data: { code: 'tenant_deleted' }
    });
  });

  it('suspends and resumes', async () => {
    mocks.findFirst.mockResolvedValue(tenant());

    expect((await tenantService.suspendTenant({ tenantId: 'mte-pro-10' })).status).toBe(
      'suspended'
    );
    expect((await tenantService.resumeTenant({ tenantId: 'mte-pro-10' })).status).toBe(
      'active'
    );
  });

  it('does not resume a deleted tenant', async () => {
    mocks.findFirst.mockResolvedValueOnce(tenant({ status: 'deleted' }));

    await expect(tenantService.resumeTenant({ tenantId: 'shtn_1' })).rejects.toMatchObject({
      data: { code: 'tenant_deleted' }
    });
  });

  it('reports unknown and purged tenants as deleted', async () => {
    mocks.findFirst.mockResolvedValueOnce(null);
    expect(await tenantService.deleteTenant({ tenantId: 'nope' })).toEqual({
      status: 'deleted'
    });

    mocks.findFirst.mockResolvedValueOnce(tenant({ status: 'deleted', purgedAt: new Date() }));
    expect(await tenantService.deleteTenant({ tenantId: 'shtn_1' })).toEqual({
      status: 'deleted'
    });
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it('marks the tenant deleted and starts the purge once', async () => {
    mocks.findFirst.mockResolvedValueOnce(tenant());

    expect(await tenantService.deleteTenant({ tenantId: 'shtn_1' })).toEqual({
      status: 'deleting'
    });
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'deleted' }) })
    );
    expect(mocks.start).toHaveBeenCalledWith('shtn_1');

    mocks.findFirst.mockResolvedValueOnce(
      tenant({ status: 'deleted', deletedAt: new Date(), purgeStartedAt: new Date() })
    );
    expect(await tenantService.deleteTenant({ tenantId: 'shtn_1' })).toEqual({
      status: 'deleting'
    });
    expect(mocks.start).toHaveBeenCalledTimes(1);
  });
});
