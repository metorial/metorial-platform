import { beforeEach, describe, expect, it, vi } from 'vitest';

let { db, slates, getTenantForSlates } = vi.hoisted(() => ({
  db: {
    slateAuthConfig: { findMany: vi.fn() },
    providerAuthConfig: { findMany: vi.fn() }
  },
  slates: {
    slateAuthConfig: { getMany: vi.fn(), resolveProfile: vi.fn() }
  },
  getTenantForSlates: vi.fn()
}));

vi.mock('@metorial-subspace/db', () => ({ db }));
vi.mock('../client', () => ({ slates, getTenantForSlates }));

let { getManySlateAuthConfigProfiles } = await import('./profile');

let resolvedConfig = (id: string, uid = `u_${id}`) => ({
  id,
  profileStatus: 'resolved' as const,
  profile: { id: uid, email: `${uid}@example.com`, name: null, imageUrl: null }
});

let storedRow = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  profileStatus: null,
  profileSource: null,
  profileUid: null,
  profileEmail: null,
  profileName: null,
  profileImageUrl: null,
  profileUpdatedAt: null,
  ...overrides
});

let setup = (count: number) => {
  let authConfigs = Array.from({ length: count }, (_, i) => ({
    authConfig: { id: `pac_${i}` },
    authConfigVersion: { slateAuthConfigOid: BigInt(i + 1) }
  }));

  db.slateAuthConfig.findMany.mockResolvedValue(
    authConfigs.map((_, i) => ({ oid: BigInt(i + 1), id: `sac_${i}` }))
  );
  db.providerAuthConfig.findMany.mockImplementation(async (args: any) =>
    args.where.id.in.map((id: string) => storedRow(id))
  );

  return { tenant: { id: 'ten_1' }, authConfigs } as any;
};

beforeEach(() => {
  vi.clearAllMocks();
  getTenantForSlates.mockResolvedValue({ id: 'st_1', identifier: 'st' });
});

describe('getManySlateAuthConfigProfiles', () => {
  it('reads profiles in chunks and maps them by auth config id', async () => {
    let data = setup(250);
    slates.slateAuthConfig.getMany.mockImplementation(async (args: any) =>
      args.slateAuthConfigIds.map((id: string) => resolvedConfig(id))
    );

    let { profiles } = await getManySlateAuthConfigProfiles(data);

    expect(slates.slateAuthConfig.getMany).toHaveBeenCalledTimes(3);
    expect(
      slates.slateAuthConfig.getMany.mock.calls.map(
        ([args]: any) => args.slateAuthConfigIds.length
      )
    ).toEqual([100, 100, 50]);
    expect(profiles.size).toBe(250);
    expect(profiles.get('pac_7')).toEqual({
      status: 'resolved',
      source: 'slates',
      uid: 'u_sac_7',
      email: 'u_sac_7@example.com',
      name: undefined,
      imageUrl: undefined
    });
  });

  it('throws when Slates is unavailable so the backfill retries the item', async () => {
    let data = setup(2);
    slates.slateAuthConfig.getMany.mockRejectedValue(new Error('unavailable'));

    await expect(getManySlateAuthConfigProfiles(data)).rejects.toThrow('unavailable');
  });

  it('throws when the tenant cannot be resolved', async () => {
    let data = setup(2);
    getTenantForSlates.mockRejectedValue(new Error('unavailable'));

    await expect(getManySlateAuthConfigProfiles(data)).rejects.toThrow('unavailable');
    expect(slates.slateAuthConfig.getMany).not.toHaveBeenCalled();
  });

  it('fails for a hub that predates profiles so the backfill retries', async () => {
    let data = setup(1);
    slates.slateAuthConfig.getMany.mockResolvedValue([{ id: 'sac_0' }]);

    await expect(getManySlateAuthConfigProfiles(data)).rejects.toThrow('Slates hub');
  });

  it('queues pending and failed profiles without waiting for enrichment', async () => {
    let data = setup(3);
    slates.slateAuthConfig.getMany.mockResolvedValue([
      { id: 'sac_0', profileStatus: 'pending', profile: null },
      { id: 'sac_1', profileStatus: 'failed', profile: null },
      { id: 'sac_2', profileStatus: 'unsupported', profile: null }
    ]);
    slates.slateAuthConfig.resolveProfile.mockResolvedValue(resolvedConfig('sac_0'));

    let { profiles } = await getManySlateAuthConfigProfiles(data);

    expect(slates.slateAuthConfig.resolveProfile).toHaveBeenCalledTimes(2);
    for (let id of ['sac_0', 'sac_1']) {
      expect(slates.slateAuthConfig.resolveProfile).toHaveBeenCalledWith({
        tenantId: 'st_1',
        slateAuthConfigId: id,
        timeoutMs: 0
      });
    }
    expect(profiles.get('pac_0')).toEqual({ status: 'pending', source: 'slates' });
    expect(profiles.get('pac_1')).toEqual({ status: 'failed', source: 'slates' });
    expect(profiles.get('pac_2')).toEqual({ status: 'unsupported', source: 'slates' });
  });

  it('propagates an enqueue failure so the backfill retries the item', async () => {
    let data = setup(1);
    slates.slateAuthConfig.getMany.mockResolvedValue([
      { id: 'sac_0', profileStatus: 'pending', profile: null }
    ]);
    slates.slateAuthConfig.resolveProfile.mockRejectedValueOnce(new Error('unavailable'));

    await expect(getManySlateAuthConfigProfiles(data)).rejects.toThrow('unavailable');
  });

  it('never returns a downgrade or overwrites a profile written during the read', async () => {
    let data = setup(3);
    slates.slateAuthConfig.getMany.mockResolvedValue([
      { id: 'sac_0', profileStatus: 'failed', profile: null },
      resolvedConfig('sac_1', 'old'),
      resolvedConfig('sac_2')
    ]);
    db.providerAuthConfig.findMany.mockResolvedValue([
      storedRow('pac_0', { profileStatus: 'resolved', profileUid: 'u_0' }),
      storedRow('pac_1', {
        profileStatus: 'resolved',
        profileUid: 'new',
        profileUpdatedAt: new Date(Date.now() + 60_000)
      }),
      storedRow('pac_2')
    ]);

    let { profiles } = await getManySlateAuthConfigProfiles(data);

    expect([...profiles.keys()]).toEqual(['pac_2']);
  });

  it('ignores auth configs without a slates backing', async () => {
    let { profiles } = await getManySlateAuthConfigProfiles({
      tenant: { id: 'ten_1' },
      authConfigs: [
        { authConfig: { id: 'pac_0' }, authConfigVersion: { slateAuthConfigOid: null } }
      ]
    } as any);

    expect(profiles.size).toBe(0);
    expect(db.slateAuthConfig.findMany).not.toHaveBeenCalled();
  });
});
