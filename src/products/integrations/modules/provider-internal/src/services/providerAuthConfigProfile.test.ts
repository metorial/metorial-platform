import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  row: null as any,
  concurrentWrite: null as null | (() => void),
  fire: vi.fn(),
  db: {
    providerAuthConfig: {
      findUniqueOrThrow: vi.fn(),
      updateMany: vi.fn()
    },
    integrationInstanceProvider: {
      findMany: vi.fn(async () => [{ id: 'iip_1' }])
    }
  }
}));

vi.mock('@lowerdeck/service', () => ({
  Service: { create: (_name: string, factory: () => unknown) => ({ build: () => factory() }) }
}));

vi.mock('@metorial-subspace/db', () => ({
  withTransaction: async (fn: (db: unknown) => Promise<unknown>) => await fn(mocks.db),
  addAfterTransactionHook: async (fn: () => Promise<unknown>) => await fn()
}));

vi.mock('@metorial/fabric', () => ({ Fabric: { fire: mocks.fire } }));

import { providerAuthConfigProfileService } from './providerAuthConfigProfile';

let stored = (overrides: Record<string, unknown> = {}) => ({
  oid: 1n,
  id: 'pac_1',
  profileStatus: null,
  profileSource: null,
  profileUid: null,
  profileEmail: null,
  profileName: null,
  profileImageUrl: null,
  profileUpdatedAt: null,
  ...overrides
});

let resolved = (uid: string) => ({
  status: 'resolved' as const,
  source: 'slates' as const,
  uid,
  email: `${uid}@example.com`
});

let apply = (profile: any, observedAt?: Date) =>
  providerAuthConfigProfileService.applyProfile({
    authConfig: { oid: 1n, id: 'pac_1' },
    profile,
    observedAt
  });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.row = stored();
  mocks.concurrentWrite = null;

  mocks.db.providerAuthConfig.findUniqueOrThrow.mockImplementation(async () => ({
    ...mocks.row
  }));
  mocks.db.providerAuthConfig.updateMany.mockImplementation(async ({ where, data }: any) => {
    if (mocks.concurrentWrite) {
      mocks.concurrentWrite();
      mocks.concurrentWrite = null;
    }

    if (mocks.row.profileUpdatedAt?.getTime() !== where.profileUpdatedAt?.getTime()) {
      return { count: 0 };
    }

    mocks.row = { ...mocks.row, ...data };
    return { count: 1 };
  });
});

describe('providerAuthConfigProfileService.applyProfile', () => {
  it('stores a profile and announces the uid change', async () => {
    let res = await apply(resolved('u1'));

    expect(res.profileUid).toBe('u1');
    expect(mocks.fire).toHaveBeenCalledWith('provider.auth_config.profile_updated:after', {
      authConfigId: 'pac_1',
      integrationInstanceProviderIds: ['iip_1'],
      previousProfileUid: null,
      profileUid: 'u1'
    });
  });

  it('upgrades unsupported, pending and failed profiles to resolved', async () => {
    for (let status of ['unsupported', 'pending', 'failed']) {
      mocks.row = stored({ profileStatus: status, profileUpdatedAt: new Date(1) });

      let res = await apply(resolved('u1'));

      expect(res.profileStatus).toBe('resolved');
    }
  });

  it('never replaces a resolved profile with a non-resolved one', async () => {
    mocks.row = stored({
      profileStatus: 'resolved',
      profileUid: 'u1',
      profileUpdatedAt: new Date(1)
    });

    for (let status of ['unsupported', 'pending', 'failed']) {
      let res = await apply({ status });
      expect(res.profileUid).toBe('u1');
    }

    expect(mocks.db.providerAuthConfig.updateMany).not.toHaveBeenCalled();
    expect(mocks.fire).not.toHaveBeenCalled();
  });

  it('replaces a resolved profile with a newer resolved one', async () => {
    mocks.row = stored({
      profileStatus: 'resolved',
      profileUid: 'u1',
      profileUpdatedAt: new Date(1)
    });

    let res = await apply(resolved('u2'));

    expect(res.profileUid).toBe('u2');
  });

  it('lets a new credentials version replace a resolved profile with any profile', async () => {
    mocks.row = stored({
      profileStatus: 'resolved',
      profileUid: 'u1',
      profileUpdatedAt: new Date(1)
    });

    let res = await providerAuthConfigProfileService.applyProfile({
      authConfig: { oid: 1n, id: 'pac_1' },
      profile: { status: 'pending', source: 'slates' },
      isNewVersion: true
    });

    expect(res.profileStatus).toBe('pending');
    expect(res.profileUid).toBeNull();
    expect(mocks.fire).toHaveBeenCalledWith(
      'provider.auth_config.profile_updated:after',
      expect.objectContaining({ previousProfileUid: 'u1', profileUid: null })
    );
  });

  it('clears the profile of a new credentials version the backend reports nothing for', async () => {
    mocks.row = stored({
      profileStatus: 'resolved',
      profileSource: 'slates',
      profileUid: 'u1',
      profileEmail: 'u1@example.com',
      profileUpdatedAt: new Date(1)
    });

    let res = await providerAuthConfigProfileService.applyProfile({
      authConfig: { oid: 1n, id: 'pac_1' },
      profile: null,
      isNewVersion: true
    });

    expect(res).toMatchObject({
      profileStatus: null,
      profileSource: null,
      profileUid: null,
      profileEmail: null
    });
  });

  it('drops a read that started before the row was last written', async () => {
    mocks.row = stored({ profileStatus: 'pending', profileUpdatedAt: new Date(2000) });

    let res = await apply(resolved('u1'), new Date(1000));

    expect(res.profileStatus).toBe('pending');
    expect(mocks.db.providerAuthConfig.updateMany).not.toHaveBeenCalled();
  });

  it('does nothing when the profile is unchanged', async () => {
    await apply(resolved('u1'));
    vi.clearAllMocks();

    await apply(resolved('u1'));

    expect(mocks.db.providerAuthConfig.updateMany).not.toHaveBeenCalled();
    expect(mocks.fire).not.toHaveBeenCalled();
  });

  it('re-decides against a write that lands between its read and its update', async () => {
    mocks.concurrentWrite = () => {
      mocks.row = {
        ...mocks.row,
        profileStatus: 'resolved',
        profileUid: 'newer',
        profileUpdatedAt: new Date(5000)
      };
    };

    let res = await apply({ status: 'unsupported' }, new Date(1000));

    expect(res.profileUid).toBe('newer');
    expect(res.profileStatus).toBe('resolved');
    expect(mocks.fire).not.toHaveBeenCalled();
  });
});
