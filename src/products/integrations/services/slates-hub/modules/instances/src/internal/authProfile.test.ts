import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(async () => ({})),
  eventCreate: vi.fn(async () => ({})),
  queryRaw: vi.fn(async () => []),
  decrypt: vi.fn(),
  getAuthProfile: vi.fn(),
  recordSlateError: vi.fn(async () => {})
}));

vi.mock('@mtsrc/slates-hub-db/db', () => {
  let db = {
    $queryRaw: mocks.queryRaw,
    slateAuthConfig: {
      findFirst: mocks.findFirst,
      findUnique: mocks.findUnique,
      update: mocks.update
    },
    slateAuthConfigEvent: { create: mocks.eventCreate }
  };

  return { db, withTransaction: async (fn: (tx: typeof db) => unknown) => fn(db) };
});

vi.mock('@mtsrc/slates-hub-db/id', () => ({
  ID: { generateIdSync: () => 'shace_test' },
  snowflake: { nextId: () => 999n }
}));

vi.mock('@mtsrc/slates-hub-module-secrets/secret', () => ({
  secretService: { DANGEROUSLY_decryptSecret: mocks.decrypt }
}));

vi.mock('@mtsrc/slates-hub-module-invocations/slateInvocation', () => ({
  slateInvocationService: {
    createInvocation: vi.fn(async () => ({})),
    getAuthProfile: mocks.getAuthProfile
  }
}));

vi.mock('@mtsrc/slates-hub-module-errors/slateError', () => ({
  slateErrorService: { recordSlateError: mocks.recordSlateError }
}));

vi.mock('@lowerdeck/sentry', () => ({
  getSentry: () => ({ captureMessage: vi.fn(), captureException: vi.fn() })
}));

let { fetchAndStoreAuthProfile, initialProfileStatus, storeAuthProfile } =
  await import('./authProfile');

let authMethod = (getProfile: boolean) => ({
  key: 'oauth',
  spec: { capabilities: getProfile ? { getProfile: { enabled: true } } : {} },
  mostRecentSpecification: { slateOid: 10n, mostRecentVersion: { oid: 11n } }
});

let stored = (overrides: Record<string, unknown> = {}) => ({
  oid: 1n,
  profileStatus: 'pending',
  profileUid: null,
  profileEmail: null,
  profileName: null,
  profileImageUrl: null,
  ...overrides
});

let config = (getProfile = true) => ({
  id: 'shac_1',
  oid: 1n,
  secretOid: 30n,
  authMethod: authMethod(getProfile),
  oauthCredentials: { scopes: ['read'] },
  tenant: { oid: 1000n }
});

let profile = {
  id: 'U1',
  email: 'a@example.com',
  name: 'A',
  imageUrl: 'https://example.com/a.png'
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.decrypt.mockResolvedValue({ input: {}, output: { accessToken: 't' } });
});

describe('initialProfileStatus', () => {
  it('is unsupported when the auth method cannot fetch profiles', () => {
    expect(initialProfileStatus(authMethod(false) as any)).toBe('unsupported');
    expect(initialProfileStatus(authMethod(true) as any)).toBe('pending');
  });
});

describe('storeAuthProfile', () => {
  it('emits profile_updated when the profile changes', async () => {
    mocks.findUnique.mockResolvedValue(stored());

    let res = await storeAuthProfile({ authConfigOid: 1n, status: 'resolved', profile });

    expect(res.changed).toBe(true);
    expect(mocks.update).toHaveBeenCalledWith({
      where: { oid: 1n },
      data: expect.objectContaining({
        profileUid: 'U1',
        profileEmail: 'a@example.com',
        profileName: 'A',
        profileImageUrl: 'https://example.com/a.png',
        profileStatus: 'resolved'
      })
    });
    expect(mocks.eventCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({ type: 'profile_updated', configOid: 1n })
    });
  });

  it('does not emit when nothing changed', async () => {
    mocks.findUnique.mockResolvedValue(
      stored({
        profileStatus: 'resolved',
        profileUid: 'U1',
        profileEmail: 'a@example.com',
        profileName: 'A',
        profileImageUrl: 'https://example.com/a.png'
      })
    );

    let res = await storeAuthProfile({
      authConfigOid: 1n,
      status: 'resolved',
      profile: { ...profile, extra: 'ignored' }
    });

    expect(res.changed).toBe(false);
    expect(mocks.eventCreate).not.toHaveBeenCalled();
  });

  it('emits when only a display field changed upstream', async () => {
    mocks.findUnique.mockResolvedValue(
      stored({
        profileStatus: 'resolved',
        profileUid: 'U1',
        profileEmail: 'old@example.com',
        profileName: 'A',
        profileImageUrl: 'https://example.com/a.png'
      })
    );

    let res = await storeAuthProfile({ authConfigOid: 1n, status: 'resolved', profile });

    expect(res.changed).toBe(true);
    expect(mocks.eventCreate).toHaveBeenCalledTimes(1);
  });

  it('keeps a resolved profile when a later fetch fails', async () => {
    mocks.findUnique.mockResolvedValue(
      stored({ profileStatus: 'resolved', profileUid: 'U1' })
    );

    let res = await storeAuthProfile({ authConfigOid: 1n, status: 'failed' });

    expect(res.changed).toBe(false);
    expect(mocks.update).toHaveBeenCalledWith({
      where: { oid: 1n },
      data: expect.objectContaining({ profileStatus: 'resolved', profileUid: 'U1' })
    });
  });
});

describe('fetchAndStoreAuthProfile', () => {
  it('marks configs whose auth method has no getProfile as unsupported', async () => {
    mocks.findFirst.mockResolvedValue(config(false));
    mocks.findUnique.mockResolvedValue(stored());

    let outcome = await fetchAndStoreAuthProfile({ configId: 'shac_1' });

    expect(outcome).toBe('unsupported');
    expect(mocks.getAuthProfile).not.toHaveBeenCalled();
    expect(mocks.update).toHaveBeenCalledWith({
      where: { oid: 1n },
      data: expect.objectContaining({ profileStatus: 'unsupported' })
    });
  });

  it('resolves the profile on success', async () => {
    mocks.findFirst.mockResolvedValue(config());
    mocks.findUnique.mockResolvedValue(stored());
    mocks.getAuthProfile.mockResolvedValue({ status: 'success', data: { profile } });

    let outcome = await fetchAndStoreAuthProfile({ configId: 'shac_1' });

    expect(outcome).toBe('resolved');
    expect(mocks.eventCreate).toHaveBeenCalledTimes(1);
  });

  it('marks the config failed and records an error when the fetch fails', async () => {
    mocks.findFirst.mockResolvedValue(config());
    mocks.findUnique.mockResolvedValue(stored());
    mocks.getAuthProfile.mockResolvedValue({
      status: 'error',
      error: { code: 'nope', message: 'Nope' },
      invocation: { id: 'inv', oid: 5n }
    });

    let outcome = await fetchAndStoreAuthProfile({ configId: 'shac_1', retryTransient: true });

    expect(outcome).toBe('failed');
    expect(mocks.recordSlateError).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'profile_fetch_failed', authConfigOid: 1n })
    );
    expect(mocks.update).toHaveBeenCalledWith({
      where: { oid: 1n },
      data: expect.objectContaining({ profileStatus: 'failed' })
    });
  });

  it('marks a malformed successful response failed without retrying', async () => {
    mocks.findFirst.mockResolvedValue(config());
    mocks.findUnique.mockResolvedValue(stored());
    mocks.getAuthProfile.mockResolvedValue({
      status: 'success',
      data: { profile: 'unexpected response' },
      invocation: { id: 'inv', oid: 5n }
    });

    let outcome = await fetchAndStoreAuthProfile({ configId: 'shac_1', retryTransient: true });

    expect(outcome).toBe('failed');
    expect(mocks.recordSlateError).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ errorCode: 'invalid_profile' })
    );
  });

  it('defers diagnostics and status changes until transient retries are exhausted', async () => {
    mocks.findFirst.mockResolvedValue(config());
    mocks.findUnique.mockResolvedValue(stored());
    mocks.getAuthProfile.mockResolvedValue({
      status: 'error',
      error: { code: 'internal_server_error', message: 'Upstream response body', status: 500 },
      invocation: { id: 'inv', oid: 5n }
    });

    let outcome = await fetchAndStoreAuthProfile({ configId: 'shac_1', retryTransient: true });

    expect(outcome).toBe('retryable');
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.recordSlateError).not.toHaveBeenCalled();

    expect(await fetchAndStoreAuthProfile({ configId: 'shac_1' })).toBe('failed');
    expect(mocks.recordSlateError).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ errorMessage: 'Auth profile lookup failed after retrying.' })
    );
  });

  it('defers while the auth output has not been produced yet', async () => {
    mocks.findFirst.mockResolvedValue(config());
    mocks.decrypt.mockResolvedValue({ input: { apiKey: 'k' } });

    let outcome = await fetchAndStoreAuthProfile({ configId: 'shac_1' });

    expect(outcome).toBe('deferred');
    expect(mocks.getAuthProfile).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('reports missing configs', async () => {
    mocks.findFirst.mockResolvedValue(null);

    expect(await fetchAndStoreAuthProfile({ configId: 'shac_x' })).toBe('not_found');
  });
});
