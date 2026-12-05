import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  findTenant: vi.fn(),
  update: vi.fn(),
  start: vi.fn()
}));

vi.mock('@mtsrc/slates-hub-db/db', () => ({ db: { tenant: { update: mocks.update } } }));

vi.mock('@mtsrc/slates-hub-module-tenants/tenant', () => ({
  tenantService: { findTenant: mocks.findTenant }
}));

vi.mock('../queues/purge', () => ({ tenantPurgeJob: { start: mocks.start } }));

let { tenantDeletionService } = await import('./tenantDeletion');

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

describe('tenantDeletionService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reports unknown and purged tenants as deleted', async () => {
    mocks.findTenant.mockResolvedValueOnce(null);
    expect(await tenantDeletionService.deleteTenant({ tenantId: 'nope' })).toEqual({
      status: 'deleted'
    });

    mocks.findTenant.mockResolvedValueOnce(
      tenant({ status: 'deleted', purgedAt: new Date() })
    );
    expect(await tenantDeletionService.deleteTenant({ tenantId: 'shtn_1' })).toEqual({
      status: 'deleted'
    });
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it('marks the tenant deleted and starts the purge once', async () => {
    mocks.findTenant.mockResolvedValueOnce(tenant());

    expect(await tenantDeletionService.deleteTenant({ tenantId: 'shtn_1' })).toEqual({
      status: 'deleting'
    });
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'deleted' }) })
    );
    expect(mocks.start).toHaveBeenCalledWith('shtn_1');

    mocks.findTenant.mockResolvedValueOnce(
      tenant({ status: 'deleted', deletedAt: new Date(), purgeStartedAt: new Date() })
    );
    expect(await tenantDeletionService.deleteTenant({ tenantId: 'shtn_1' })).toEqual({
      status: 'deleting'
    });
    expect(mocks.start).toHaveBeenCalledTimes(1);
  });

  it('restarts a purge that has been running for too long', async () => {
    mocks.findTenant.mockResolvedValueOnce(
      tenant({
        status: 'deleted',
        deletedAt: new Date(0),
        purgeStartedAt: new Date(Date.now() - 7 * 60 * 60 * 1000)
      })
    );

    expect(await tenantDeletionService.deleteTenant({ tenantId: 'shtn_1' })).toEqual({
      status: 'deleting'
    });
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ deletedAt: new Date(0) }) })
    );
    expect(mocks.start).toHaveBeenCalledWith('shtn_1');
  });
});
