import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  fetchAndStoreAuthProfile: vi.fn(),
  updateProfileAdd: vi.fn(async () => {}),
  findFirst: vi.fn(),
  delay: vi.fn()
}));

vi.mock('@lowerdeck/delay', () => ({ delay: mocks.delay }));

vi.mock('@mtsrc/slates-hub-db/db', () => ({
  db: { slateAuthConfig: { findFirst: mocks.findFirst } }
}));

vi.mock('@mtsrc/slates-hub-db/id', () => ({
  ID: { generateId: vi.fn() },
  snowflake: { nextId: () => 999n }
}));

vi.mock('../internal/authProfile', () => ({
  fetchAndStoreAuthProfile: mocks.fetchAndStoreAuthProfile,
  initialProfileStatus: vi.fn()
}));

vi.mock('../queues/instance/updateProfile', () => ({
  updateProfileQueue: { add: mocks.updateProfileAdd }
}));

vi.mock('../queues/instance/processAuth', () => ({
  processAuthQueue: { add: vi.fn() }
}));

vi.mock('@mtsrc/slates-hub-module-secrets/secret', () => ({ secretService: {} }));

vi.mock('@mtsrc/slates-hub-protocol/validateJsonSchema', () => ({
  validateJsonSchema: vi.fn()
}));

let { slateAuthConfigService } = await import('./slateAuthConfig');

let tenant = { oid: 1000n } as any;

let authConfig = (profileStatus: string) =>
  ({ id: 'shac_1', oid: 1n, tenantOid: 1000n, profileStatus }) as any;

let never = () => new Promise<never>(() => {});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findFirst.mockImplementation(async () => ({
    id: 'shac_1',
    profileStatus: 'resolved'
  }));
});

describe('resolveSlateAuthConfigProfile', () => {
  it('fetches inline and returns the updated config', async () => {
    mocks.delay.mockImplementation(never);
    mocks.fetchAndStoreAuthProfile.mockResolvedValue('resolved');

    let res = await slateAuthConfigService.resolveSlateAuthConfigProfile({
      tenant,
      slateAuthConfig: authConfig('pending')
    });

    expect(mocks.fetchAndStoreAuthProfile).toHaveBeenCalledWith({ configId: 'shac_1' });
    expect(mocks.updateProfileAdd).not.toHaveBeenCalled();
    expect(res.profileStatus).toBe('resolved');
  });

  it('falls back to the queue when the inline fetch times out', async () => {
    mocks.delay.mockResolvedValue(undefined);
    mocks.fetchAndStoreAuthProfile.mockImplementation(never);
    mocks.findFirst.mockResolvedValue({ id: 'shac_1', profileStatus: 'pending' });

    let res = await slateAuthConfigService.resolveSlateAuthConfigProfile({
      tenant,
      slateAuthConfig: authConfig('pending'),
      timeoutMs: 50
    });

    expect(mocks.delay).toHaveBeenCalledWith(50);
    expect(mocks.updateProfileAdd).toHaveBeenCalledWith({ configId: 'shac_1' });
    expect(res.profileStatus).toBe('pending');
  });

  it('falls back to the queue when the inline fetch throws', async () => {
    mocks.delay.mockImplementation(never);
    mocks.fetchAndStoreAuthProfile.mockRejectedValue(new Error('boom'));

    await slateAuthConfigService.resolveSlateAuthConfigProfile({
      tenant,
      slateAuthConfig: authConfig('failed')
    });

    expect(mocks.updateProfileAdd).toHaveBeenCalledWith({ configId: 'shac_1' });
  });

  it('caps the timeout', async () => {
    mocks.delay.mockResolvedValue(undefined);
    mocks.fetchAndStoreAuthProfile.mockImplementation(never);

    await slateAuthConfigService.resolveSlateAuthConfigProfile({
      tenant,
      slateAuthConfig: authConfig('pending'),
      timeoutMs: 60_000
    });

    expect(mocks.delay).toHaveBeenCalledWith(10_000);
  });

  it('does not fetch configs that are already settled', async () => {
    for (let status of ['resolved', 'unsupported']) {
      await slateAuthConfigService.resolveSlateAuthConfigProfile({
        tenant,
        slateAuthConfig: authConfig(status)
      });
    }

    expect(mocks.fetchAndStoreAuthProfile).not.toHaveBeenCalled();
    expect(mocks.updateProfileAdd).not.toHaveBeenCalled();
  });
});
