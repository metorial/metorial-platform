import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findUnique: vi.fn(),
  findMany: vi.fn(),
  upsert: vi.fn(),
  update: vi.fn(),
  updateConnections: vi.fn(),
  start: vi.fn()
}));

vi.mock('@mtsrc/mcp-runtime-db', () => ({
  db: {
    tenant: {
      findFirst: mocks.findFirst,
      findUnique: mocks.findUnique,
      findMany: mocks.findMany,
      upsert: mocks.upsert,
      update: mocks.update
    },
    serverConnection: { updateMany: mocks.updateConnections }
  },
  ID: { generateId: async () => 'tn_new' },
  snowflake: { nextId: () => 1n }
}));

vi.mock('../queues/purge', () => ({ tenantPurgeJob: { start: mocks.start } }));

vi.mock('@mtsrc/mcp-runtime-env', () => ({
  integrationsOAuthCallbackUrl: null,
  oauthCallbackUrl: 'https://example.test/callback'
}));

vi.mock('../internal/functionBayTenant', () => ({ linkFunctionBayTenant: vi.fn() }));

let { tenantService } = await import('./tenant');

let tenant = (overrides: Record<string, unknown> = {}) => ({
  oid: 10n,
  id: 'tn_1',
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
    await expect(tenantService.getTenantById({ id: 'tn_1' })).rejects.toMatchObject({
      data: { code: 'tenant_suspended' }
    });

    mocks.findFirst.mockResolvedValueOnce(tenant({ status: 'deleted' }));
    await expect(tenantService.getTenantById({ id: 'tn_1' })).rejects.toMatchObject({
      data: { code: 'tenant_deleted' }
    });
  });

  it('suspends, closing open connections, and resumes', async () => {
    mocks.findFirst.mockResolvedValue(tenant());

    expect((await tenantService.suspendTenant({ tenantId: 'mte-pro-10' })).status).toBe(
      'suspended'
    );
    expect(mocks.updateConnections).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'disconnected' }) })
    );
    expect((await tenantService.resumeTenant({ tenantId: 'mte-pro-10' })).status).toBe(
      'active'
    );
  });

  it('does not resume a deleted tenant', async () => {
    mocks.findFirst.mockResolvedValueOnce(tenant({ status: 'deleted' }));

    await expect(tenantService.resumeTenant({ tenantId: 'tn_1' })).rejects.toMatchObject({
      data: { code: 'tenant_deleted' }
    });
  });

  it('reports unknown and purged tenants as deleted', async () => {
    mocks.findFirst.mockResolvedValueOnce(null);
    expect(await tenantService.deleteTenant({ tenantId: 'nope' })).toEqual({
      status: 'deleted'
    });

    mocks.findFirst.mockResolvedValueOnce(tenant({ status: 'deleted', purgedAt: new Date() }));
    expect(await tenantService.deleteTenant({ tenantId: 'tn_1' })).toEqual({
      status: 'deleted'
    });
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it('marks the tenant deleted and starts the purge once', async () => {
    mocks.findFirst.mockResolvedValueOnce(tenant());

    expect(await tenantService.deleteTenant({ tenantId: 'tn_1' })).toEqual({
      status: 'deleting'
    });
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'deleted' }) })
    );
    expect(mocks.start).toHaveBeenCalledWith('tn_1');

    mocks.findFirst.mockResolvedValueOnce(
      tenant({ status: 'deleted', deletedAt: new Date(), purgeStartedAt: new Date() })
    );
    expect(await tenantService.deleteTenant({ tenantId: 'tn_1' })).toEqual({
      status: 'deleting'
    });
    expect(mocks.start).toHaveBeenCalledTimes(1);
  });

  it('lists only inactive tenants among the given oids', async () => {
    mocks.findMany.mockResolvedValueOnce([{ oid: 2n }]);

    expect(await tenantService.listInactiveTenantOids({ tenantOids: [1n, 2n] })).toEqual([2n]);
    expect(await tenantService.listInactiveTenantOids({ tenantOids: [] })).toEqual([]);
    expect(mocks.findMany).toHaveBeenCalledTimes(1);
  });
});
