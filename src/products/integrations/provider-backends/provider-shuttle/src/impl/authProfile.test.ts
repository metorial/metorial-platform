import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  db: {
    shuttleServer: { findFirstOrThrow: vi.fn() },
    shuttleAuthConfig: { create: vi.fn(), findMany: vi.fn(), upsert: vi.fn() },
    shuttleOAuthSetup: { findUniqueOrThrow: vi.fn() }
  },
  getTenantForShuttle: vi.fn(),
  createAuthConfig: vi.fn(),
  getManyAuthConfigs: vi.fn(),
  getSetupLogs: vi.fn()
}));

vi.mock('@metorial-subspace/db', () => ({
  db: mocks.db,
  snowflake: { nextId: () => 1n }
}));

vi.mock('../client', () => ({
  getTenantForShuttle: mocks.getTenantForShuttle,
  shuttle: {
    serverAuthConfig: {
      create: mocks.createAuthConfig,
      getMany: mocks.getManyAuthConfigs
    },
    serverOAuthSetup: { getLogsSync: mocks.getSetupLogs }
  }
}));

import { mapShuttleAuthConfigProfile } from '../lib/authConfigProfile';
import { ProviderAuth } from './auth';

let resolvedProfile = {
  id: 'user-1',
  source: 'id_token' as 'userinfo' | 'id_token' | 'access_token',
  email: 'user@example.com',
  name: 'User One',
  imageUrl: 'https://example.com/u.png',
  data: {}
};

let shuttleConfig = (id: string, profile: typeof resolvedProfile | null) => ({
  id,
  profile,
  profileStatus: profile ? ('resolved' as const) : ('unsupported' as const)
});

let authConfigEntry = (
  n: number,
  opts: { shuttleOid?: bigint | null; profileStatus?: string | null } = {}
) => ({
  authConfig: { id: `pac_${n}`, oid: BigInt(n), profileStatus: opts.profileStatus ?? null },
  authConfigVersion: {
    shuttleAuthConfigOid: opts.shuttleOid === undefined ? BigInt(1000 + n) : opts.shuttleOid
  }
});

let provider = () => new ProviderAuth({ backend: {} as any });

let getManyProfiles = (authConfigs: any[]) =>
  provider().getManyProviderAuthConfigProfiles({
    tenant: { oid: 1n } as any,
    authConfigs
  });

beforeEach(() => {
  vi.clearAllMocks();

  mocks.db.shuttleAuthConfig.findMany.mockImplementation(async ({ where }: any) =>
    where.oid.in.map((oid: bigint) => ({ oid, id: `sac_${oid}` }))
  );
  mocks.getManyAuthConfigs.mockImplementation(async ({ serverAuthConfigIds }: any) => ({
    items: serverAuthConfigIds.map((id: string) => shuttleConfig(id, resolvedProfile)),
    missingProfilesResolved: true
  }));
});

describe('mapShuttleAuthConfigProfile', () => {
  it('maps a resolved profile with its source and uid', () => {
    expect(mapShuttleAuthConfigProfile(shuttleConfig('sac_1', resolvedProfile))).toEqual({
      status: 'resolved',
      source: 'id_token',
      uid: 'user-1',
      email: 'user@example.com',
      name: 'User One',
      imageUrl: 'https://example.com/u.png'
    });
  });

  it('passes each source through unchanged', () => {
    for (let source of ['userinfo', 'id_token', 'access_token'] as const) {
      expect(
        mapShuttleAuthConfigProfile(shuttleConfig('sac_1', { ...resolvedProfile, source }))
          ?.source
      ).toBe(source);
    }
  });

  it('drops empty display fields instead of storing nulls', () => {
    expect(
      mapShuttleAuthConfigProfile(
        shuttleConfig('sac_1', {
          ...resolvedProfile,
          email: null,
          name: null,
          imageUrl: null
        } as any)
      )
    ).toEqual({ status: 'resolved', source: 'id_token', uid: 'user-1' });
  });

  it('reports configs without a profile as unsupported', () => {
    expect(mapShuttleAuthConfigProfile(shuttleConfig('sac_1', null))).toEqual({
      status: 'unsupported'
    });
  });

  it('never uses an empty sub as uid', () => {
    expect(
      mapShuttleAuthConfigProfile(shuttleConfig('sac_1', { ...resolvedProfile, id: ' ' }))
    ).toEqual({ status: 'unsupported' });
  });
});

describe('createProviderAuthConfig', () => {
  it('returns the Shuttle profile of a static-token config as unsupported', async () => {
    mocks.db.shuttleServer.findFirstOrThrow.mockResolvedValue({ oid: 20n, id: 'ser_1' });
    mocks.getTenantForShuttle.mockResolvedValue({ id: 'ten_1' });
    mocks.createAuthConfig.mockResolvedValue(shuttleConfig('sac_1', null));
    mocks.db.shuttleAuthConfig.create.mockResolvedValue({ oid: 30n, id: 'sac_1' });

    let res = await provider().createProviderAuthConfig({
      tenant: { oid: 1n, projectOid: 2n } as any,
      provider: { defaultVariant: { shuttleServerOid: 20n } } as any,
      providerVersion: { shuttleServerVersionOid: 21n } as any,
      input: { accessToken: 'token' }
    } as any);

    expect(res.profile).toEqual({ status: 'unsupported' });
  });
});

describe('retrieveProviderOAuthSetup', () => {
  beforeEach(() => {
    mocks.db.shuttleOAuthSetup.findUniqueOrThrow.mockResolvedValue({
      oid: 40n,
      id: 'sos_1',
      shuttleServerOid: 20n
    });
    mocks.db.shuttleAuthConfig.upsert.mockResolvedValue({ oid: 30n, id: 'sac_1' });
  });

  it('returns the resolved profile once the setup completed', async () => {
    mocks.getSetupLogs.mockResolvedValue({
      status: 'completed',
      url: 'https://example.com',
      events: [],
      authConfig: shuttleConfig('sac_1', resolvedProfile)
    });

    let res = await provider().retrieveProviderOAuthSetup({
      tenant: { oid: 1n, projectOid: 2n } as any,
      setup: { shuttleOAuthSetupOid: 40n } as any
    } as any);

    expect(res.profile).toMatchObject({
      status: 'resolved',
      uid: 'user-1',
      source: 'id_token'
    });
  });

  it('returns no profile while the setup is pending', async () => {
    mocks.getSetupLogs.mockResolvedValue({
      status: 'pending',
      url: 'https://example.com',
      events: [],
      authConfig: null
    });

    let res = await provider().retrieveProviderOAuthSetup({
      tenant: { oid: 1n, projectOid: 2n } as any,
      setup: { shuttleOAuthSetupOid: 40n } as any
    } as any);

    expect(res.profile).toBeUndefined();
  });
});

describe('getManyProviderAuthConfigProfiles', () => {
  it('keys profiles by integrations auth config id', async () => {
    let { profiles } = await getManyProfiles([authConfigEntry(1), authConfigEntry(2)]);

    expect([...profiles.keys()]).toEqual(['pac_1', 'pac_2']);
    expect(profiles.get('pac_1')).toMatchObject({ status: 'resolved', uid: 'user-1' });
  });

  it('asks Shuttle in chunks of at most 500 ids', async () => {
    let entries = Array.from({ length: 1201 }, (_, i) => authConfigEntry(i + 1));

    let { profiles } = await getManyProfiles(entries);

    let sizes = mocks.getManyAuthConfigs.mock.calls.map(
      ([input]: any) => input.serverAuthConfigIds.length
    );
    expect(sizes).toEqual([500, 500, 201]);
    expect(profiles.size).toBe(1201);
  });

  it('does not call Shuttle when nothing is Shuttle-backed', async () => {
    let { profiles } = await getManyProfiles([authConfigEntry(1, { shuttleOid: null })]);

    expect(mocks.getManyAuthConfigs).not.toHaveBeenCalled();
    expect(mocks.db.shuttleAuthConfig.findMany).not.toHaveBeenCalled();
    expect(profiles.get('pac_1')).toEqual({ status: 'unsupported' });
  });

  it('marks configs without an identity as unsupported', async () => {
    mocks.getManyAuthConfigs.mockResolvedValue({ items: [shuttleConfig('sac_1001', null)], missingProfilesResolved: true });

    let { profiles } = await getManyProfiles([authConfigEntry(1)]);

    expect(profiles.get('pac_1')).toEqual({ status: 'unsupported' });
  });

  it('leaves configs Shuttle does not return pending', async () => {
    mocks.getManyAuthConfigs.mockResolvedValue({ items: [], missingProfilesResolved: true });

    let { profiles } = await getManyProfiles([authConfigEntry(1)]);

    expect(profiles.has('pac_1')).toBe(false);
  });

  it('asks Shuttle to resolve profiles it has not stored yet', async () => {
    await getManyProfiles([authConfigEntry(1)]);

    expect(mocks.getManyAuthConfigs).toHaveBeenCalledWith({
      serverAuthConfigIds: ['sac_1001'],
      resolveMissingProfiles: true
    });
  });

  it('leaves out configs from a Shuttle that predates profiles', async () => {
    mocks.getManyAuthConfigs.mockResolvedValue({ items: [{ id: 'sac_1001' }], missingProfilesResolved: true });

    let { profiles } = await getManyProfiles([authConfigEntry(1)]);

    expect(profiles.size).toBe(0);
  });

  it('fails instead of storing unsupported when Shuttle ignores the resolve option', async () => {
    mocks.getManyAuthConfigs.mockResolvedValue({ items: [shuttleConfig('sac_1001', null)] });

    await expect(getManyProfiles([authConfigEntry(1)])).rejects.toThrow('Shuttle cannot');
  });

  it('lets Shuttle errors surface so the caller retries', async () => {
    mocks.getManyAuthConfigs.mockRejectedValue(new Error('unavailable'));

    await expect(getManyProfiles([authConfigEntry(1)])).rejects.toThrow('unavailable');
  });
});
