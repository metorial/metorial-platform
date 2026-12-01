import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  db: {
    tenant: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      upsert: vi.fn(),
      update: vi.fn()
    }
  },
  start: vi.fn()
}));

vi.mock('../db', () => ({ db: mocks.db }));
vi.mock('../id', () => ({
  ID: { generateId: vi.fn(async () => 'fins_new') },
  snowflake: { nextId: vi.fn(() => 1n) }
}));
vi.mock('../queues/purgeDeletedTenant', () => ({
  purgeDeletedTenantJob: { start: mocks.start }
}));

import { tenantService } from './tenant';

let tenant = (overrides: Record<string, unknown> = {}) => ({
  oid: 1n,
  id: 'fins_1',
  identifier: 'mte-pro-1',
  name: 'Project',
  status: 'active',
  deletedAt: null,
  purgeStartedAt: null,
  purgedAt: null,
  createdAt: new Date(),
  ...overrides
});

describe('tenantService lifecycle', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('refuses to recreate a deleted identifier', async () => {
    mocks.db.tenant.findUnique.mockResolvedValue({ status: 'deleted' });

    await expect(
      tenantService.upsertTenant({ input: { name: 'Project', identifier: 'mte-pro-1' } })
    ).rejects.toMatchObject({ data: { code: 'tenant_deleted' } });
    expect(mocks.db.tenant.upsert).not.toHaveBeenCalled();
  });

  it('rejects suspended and deleted tenants for normal calls', async () => {
    mocks.db.tenant.findFirst.mockResolvedValueOnce(tenant({ status: 'suspended' }));
    await expect(tenantService.getTenantById({ id: 'fins_1' })).rejects.toMatchObject({
      data: { code: 'tenant_suspended' }
    });

    mocks.db.tenant.findFirst.mockResolvedValueOnce(tenant({ status: 'deleted' }));
    await expect(tenantService.getTenantById({ id: 'fins_1' })).rejects.toMatchObject({
      data: { code: 'tenant_deleted' }
    });
  });

  it('reports unknown and purged tenants as deleted', async () => {
    mocks.db.tenant.findFirst.mockResolvedValueOnce(null);
    await expect(tenantService.deleteTenant({ tenantId: 'mte-pro-x' })).resolves.toEqual({
      status: 'deleted'
    });

    mocks.db.tenant.findFirst.mockResolvedValueOnce(
      tenant({ status: 'deleted', purgedAt: new Date() })
    );
    await expect(tenantService.deleteTenant({ tenantId: 'mte-pro-1' })).resolves.toEqual({
      status: 'deleted'
    });
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it('marks the tenant deleted and starts the purge once', async () => {
    mocks.db.tenant.findFirst.mockResolvedValueOnce(tenant());
    await expect(tenantService.deleteTenant({ tenantId: 'mte-pro-1' })).resolves.toEqual({
      status: 'deleting'
    });
    expect(mocks.db.tenant.update).toHaveBeenCalledWith({
      where: { oid: 1n },
      data: expect.objectContaining({ status: 'deleted', deletedAt: expect.any(Date) })
    });
    expect(mocks.start).toHaveBeenCalledWith('fins_1');

    mocks.db.tenant.findFirst.mockResolvedValueOnce(
      tenant({ status: 'deleted', deletedAt: new Date(), purgeStartedAt: new Date() })
    );
    await expect(tenantService.deleteTenant({ tenantId: 'mte-pro-1' })).resolves.toEqual({
      status: 'deleting'
    });
    expect(mocks.start).toHaveBeenCalledTimes(1);
  });

  it('restarts a purge that has stalled', async () => {
    let longAgo = new Date(Date.now() - 7 * 60 * 60 * 1000);
    mocks.db.tenant.findFirst.mockResolvedValueOnce(
      tenant({ status: 'deleted', deletedAt: longAgo, purgeStartedAt: longAgo })
    );

    await tenantService.deleteTenant({ tenantId: 'mte-pro-1' });

    expect(mocks.db.tenant.update).toHaveBeenCalledWith({
      where: { oid: 1n },
      data: expect.objectContaining({ deletedAt: longAgo, purgeStartedAt: expect.any(Date) })
    });
    expect(mocks.start).toHaveBeenCalledWith('fins_1');
  });
});
