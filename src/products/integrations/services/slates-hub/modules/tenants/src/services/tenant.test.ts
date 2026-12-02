import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findUnique: vi.fn(),
  upsert: vi.fn(),
  update: vi.fn()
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
});
