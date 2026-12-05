import { beforeEach, describe, expect, it, vi } from 'vitest';

let { db, slates, applyProfile, queues } = vi.hoisted(() => ({
  db: {
    slateAuthConfig: { findUnique: vi.fn() },
    providerAuthConfigVersion: { findUnique: vi.fn() },
    providerAuthConfigEvent: { findUnique: vi.fn(), create: vi.fn() },
    providerAuthConfig: { findUniqueOrThrow: vi.fn() },
    providerAuthConfigError: { findUnique: vi.fn() }
  },
  slates: { slateAuthConfig: { get: vi.fn() } },
  applyProfile: vi.fn(),
  queues: {} as Record<string, (data: any) => Promise<void>>
}));

vi.mock('@lowerdeck/queue', () => ({
  QueueRetryError: class extends Error {},
  createQueue: (opts: { name: string }) => ({
    add: vi.fn(),
    addManyWithOps: vi.fn(),
    process: (run: (data: any) => Promise<void>) => {
      queues[opts.name] = run;
      return {};
    }
  })
}));
vi.mock('@lowerdeck/lock', () => ({
  createLock: () => ({ usingLock: (_key: string, run: () => Promise<void>) => run() })
}));
vi.mock('@metorial-subspace/db', () => ({ db, getId: () => ({ oid: 1n, id: 'pace_1' }) }));
vi.mock('@metorial-subspace/module-provider-internal', () => ({
  providerAuthConfigProfileService: { applyProfile }
}));
vi.mock('@metorial-subspace/module-provider-issue', () => ({
  providerIssueRecorderService: { recordAuthConfigError: vi.fn() }
}));
vi.mock('@metorial/module-usage', () => ({
  recordProviderAuthEventUsage: vi.fn(),
  recordProviderAuthErrorUsage: vi.fn()
}));
vi.mock('@metorial-subspace/provider-utils', () => ({
  createProviderInvocationId: (type: string, id: string) => `${type}:${id}`,
  getRetentionPolicy: () => ({ collectErrors: true, storeErrorPayload: true }),
  redactJsonShape: (value: unknown) => value,
  redactSensitiveKeys: (value: unknown) => value
}));
vi.mock('../../backend', () => ({ backend: { id: 'kbe_1' } }));
vi.mock('../../client', () => ({
  slates,
  getTenantForSlates: async () => ({ id: 'st_1', identifier: 'st' })
}));
vi.mock('../../env', () => ({ env: { service: { REDIS_URL: 'redis://localhost' } } }));

await import('./authConfigEvents');

let processEvent = (type: string) =>
  queues['sub/slt/authEvt/single']!({
    event: { id: 'sace_1', type, authConfigId: 'sac_1', invocation: null, error: null }
  });

let storedAuthConfig = (overrides: Record<string, unknown> = {}) => ({
  oid: 10n,
  id: 'pac_1',
  currentVersionOid: 20n,
  profileStatus: 'pending',
  profileSource: 'slates',
  profileUid: null,
  profileEmail: null,
  profileName: null,
  profileImageUrl: null,
  ...overrides
});

beforeEach(() => {
  vi.clearAllMocks();

  db.slateAuthConfig.findUnique.mockResolvedValue({ oid: 1n, id: 'sac_1' });
  db.providerAuthConfigVersion.findUnique.mockResolvedValue({
    oid: 20n,
    authConfigOid: 10n,
    authCredentialsOid: null,
    authConfig: { id: 'pac_1', tenant: { id: 'ten_1' } }
  });
  db.providerAuthConfigEvent.findUnique.mockResolvedValue({ oid: 30n });
});

describe('profile_updated auth config events', () => {
  it('applies the current Slates profile', async () => {
    db.providerAuthConfig.findUniqueOrThrow.mockResolvedValue(storedAuthConfig());
    slates.slateAuthConfig.get.mockResolvedValue({
      profileStatus: 'resolved',
      profile: { id: 'u_1', email: 'a@example.com', name: 'A', imageUrl: null }
    });

    await processEvent('profile_updated');

    expect(slates.slateAuthConfig.get).toHaveBeenCalledWith({
      tenantId: 'st_1',
      slateAuthConfigId: 'sac_1'
    });
    expect(applyProfile).toHaveBeenCalledWith({
      authConfig: expect.objectContaining({ id: 'pac_1' }),
      profile: {
        status: 'resolved',
        source: 'slates',
        uid: 'u_1',
        email: 'a@example.com',
        name: 'A',
        imageUrl: undefined
      }
    });
    expect(db.providerAuthConfigError.findUnique).not.toHaveBeenCalled();
  });

  it('propagates a status change from pending to unsupported', async () => {
    db.providerAuthConfig.findUniqueOrThrow.mockResolvedValue(storedAuthConfig());
    slates.slateAuthConfig.get.mockResolvedValue({
      profileStatus: 'unsupported',
      profile: null
    });

    await processEvent('profile_updated');

    expect(applyProfile).toHaveBeenCalledWith({
      authConfig: expect.anything(),
      profile: { status: 'unsupported', source: 'slates' }
    });
  });

  it('does not downgrade a resolved profile', async () => {
    db.providerAuthConfig.findUniqueOrThrow.mockResolvedValue(
      storedAuthConfig({ profileStatus: 'resolved', profileUid: 'u_1' })
    );
    slates.slateAuthConfig.get.mockResolvedValue({ profileStatus: 'failed', profile: null });

    await processEvent('profile_updated');

    expect(applyProfile).not.toHaveBeenCalled();
  });

  it('skips a profile that is already stored', async () => {
    db.providerAuthConfig.findUniqueOrThrow.mockResolvedValue(
      storedAuthConfig({ profileStatus: 'resolved', profileUid: 'u_1' })
    );
    slates.slateAuthConfig.get.mockResolvedValue({
      profileStatus: 'resolved',
      profile: { id: 'u_1', email: null, name: null, imageUrl: null }
    });

    await processEvent('profile_updated');

    expect(applyProfile).not.toHaveBeenCalled();
  });

  it('ignores events for a slate auth config that is no longer the current version', async () => {
    db.providerAuthConfig.findUniqueOrThrow.mockResolvedValue(
      storedAuthConfig({ currentVersionOid: 21n })
    );

    await processEvent('profile_updated');

    expect(slates.slateAuthConfig.get).not.toHaveBeenCalled();
    expect(applyProfile).not.toHaveBeenCalled();
  });

  it('lets the job retry when Slates is unavailable', async () => {
    db.providerAuthConfig.findUniqueOrThrow.mockResolvedValue(storedAuthConfig());
    slates.slateAuthConfig.get.mockRejectedValue(new Error('unavailable'));

    await expect(processEvent('profile_updated')).rejects.toThrow('unavailable');
    expect(applyProfile).not.toHaveBeenCalled();
  });

  it('leaves other event types alone', async () => {
    await processEvent('oauth_token_refresh_completed');

    expect(db.providerAuthConfig.findUniqueOrThrow).not.toHaveBeenCalled();
    expect(applyProfile).not.toHaveBeenCalled();
  });
});
