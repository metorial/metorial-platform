import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  db: { ssoDirectory: { findFirst: vi.fn() } }
}));

vi.mock('@lowerdeck/service', () => ({
  Service: {
    create: vi.fn((_name: string, factory: () => unknown) => ({
      build: () => factory()
    }))
  }
}));

vi.mock('@lowerdeck/pagination', () => ({
  Paginator: { create: vi.fn() }
}));

vi.mock('@mtsrc/auth-core-db', () => ({
  db: mocks.db,
  getId: vi.fn()
}));

vi.mock('../../lib/jackson', () => ({ jackson: {} }));

vi.mock('../../queues/disableSsoDirectoryUsers', () => ({
  enqueueDisableSsoDirectoryUsers: vi.fn()
}));

let { ssoDirectoryService } = await import('./directory');

describe('ssoDirectoryService.getDirectoryByInternalId', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('only resolves SCIM directories of live tenants on active apps', async () => {
    mocks.db.ssoDirectory.findFirst.mockResolvedValue(null);

    await expect(
      ssoDirectoryService.getDirectoryByInternalId({ internalId: 'dir_internal' })
    ).resolves.toBeNull();

    expect(mocks.db.ssoDirectory.findFirst).toHaveBeenCalledWith({
      where: {
        internalId: 'dir_internal',
        status: 'active',
        connection: {
          status: 'active',
          tenant: { deletedAt: null, app: { status: 'active' } }
        }
      },
      include: { connection: { include: { tenant: true } } }
    });
  });
});
