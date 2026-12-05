import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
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
  initialProfileStatus: vi.fn()
}));

vi.mock('../queues/instance/updateProfile', () => ({
  enqueueAuthProfileUpdate: mocks.updateProfileAdd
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
  ({ id: 'shac_1', oid: 1n, tenantOid: 1000n, profileStatus, updatedAt: new Date(0) }) as any;

beforeEach(() => {
  vi.resetAllMocks();
});

describe('resolveSlateAuthConfigProfile', () => {
  it('queues pending profiles and returns the result once the worker updates it', async () => {
    mocks.findFirst
      .mockResolvedValueOnce(authConfig('pending'))
      .mockResolvedValueOnce(authConfig('resolved'));

    let result = await slateAuthConfigService.resolveSlateAuthConfigProfile({
      tenant,
      slateAuthConfig: authConfig('pending')
    });

    expect(mocks.updateProfileAdd).toHaveBeenCalledOnce();
    expect(mocks.updateProfileAdd).toHaveBeenCalledWith({ configId: 'shac_1' });
    expect(result.profileStatus).toBe('resolved');
  });

  it('returns the stored profile immediately when the caller requests a background lookup', async () => {
    mocks.findFirst.mockResolvedValue(authConfig('failed'));

    let result = await slateAuthConfigService.resolveSlateAuthConfigProfile({
      tenant,
      slateAuthConfig: authConfig('failed'),
      timeoutMs: 0
    });

    expect(mocks.updateProfileAdd).toHaveBeenCalledWith({ configId: 'shac_1' });
    expect(mocks.delay).not.toHaveBeenCalled();
    expect(mocks.findFirst).toHaveBeenCalledOnce();
    expect(result.profileStatus).toBe('failed');
  });

  it('returns the pending profile after its wait budget expires', async () => {
    mocks.findFirst.mockResolvedValue(authConfig('pending'));

    let clock = vi
      .spyOn(Date, 'now')
      .mockReturnValueOnce(100)
      .mockReturnValueOnce(100)
      .mockReturnValueOnce(100)
      .mockReturnValue(150);

    try {
      let result = await slateAuthConfigService.resolveSlateAuthConfigProfile({
        tenant,
        slateAuthConfig: authConfig('pending'),
        timeoutMs: 50
      });

      expect(mocks.delay).toHaveBeenCalledExactlyOnceWith(50);
      expect(result.profileStatus).toBe('pending');
    } finally {
      clock.mockRestore();
    }
  });

  it.each(['resolved', 'unsupported'])('does not queue a %s profile', async status => {
    mocks.findFirst.mockResolvedValue(authConfig(status));

    await slateAuthConfigService.resolveSlateAuthConfigProfile({
      tenant,
      slateAuthConfig: authConfig('pending')
    });

    expect(mocks.updateProfileAdd).not.toHaveBeenCalled();
  });
});
