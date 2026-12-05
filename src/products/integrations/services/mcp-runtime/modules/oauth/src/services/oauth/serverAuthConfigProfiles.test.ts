import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  configs: [] as any[],
  tokens: new Map<bigint, any>(),
  resolveIdTokenIdentity: vi.fn(),
  upsertProfile: vi.fn()
}));

let dbMock = vi.hoisted(() => ({
  serverAuthConfig: {
    findMany: vi.fn(async () =>
      mocks.configs.map(config => ({
        ...config,
        remoteOAuthConnectionAuthToken: config.tokenOid
          ? { ...mocks.tokens.get(config.tokenOid) }
          : null
      }))
    )
  },
  remoteOAuthConnectionAuthToken: {
    findUnique: vi.fn(async ({ where }: any) => {
      let token = mocks.tokens.get(where.oid);
      return token ? { ...token, config: { config: {} }, tenant: {} } : null;
    }),
    updateMany: vi.fn(async ({ where, data }: any) => {
      let token = mocks.tokens.get(where.oid);
      if (!token || token.connectionProfileOid) return { count: 0 };
      token.connectionProfileOid = data.connectionProfileOid;
      token.connectionProfile = { oid: data.connectionProfileOid, sub: 'user-1' };
      return { count: 1 };
    })
  },
  remoteOAuthConnectionSetup: { updateMany: vi.fn() }
}));

vi.mock('@mtsrc/mcp-runtime-db', () => ({
  db: dbMock,
  getId: () => ({}),
  withTransaction: (cb: (db: unknown) => Promise<unknown>) => cb(dbMock)
}));
vi.mock('@mtsrc/mcp-runtime-network', () => ({ createEgressContext: () => ({}) }));
vi.mock('@mtsrc/mcp-runtime-oauth-utils', () => ({
  resolveIdTokenIdentity: mocks.resolveIdTokenIdentity
}));
vi.mock('@mtsrc/mcp-runtime-module-secrets', () => ({ secretService: {} }));
vi.mock('./remote/profile', () => ({
  remoteOAuthConnectionProfileService: { upsertProfile: mocks.upsertProfile }
}));

import { serverAuthConfigService } from './serverAuthConfig';

let token = (oid: bigint, overrides: Record<string, unknown> = {}) => ({
  oid,
  tenantOid: 1n,
  source: 'oauth',
  idToken: 'header.payload.sig',
  connectionOid: 10n,
  connectionProfileOid: null,
  connectionProfile: null,
  createdAt: new Date(0),
  ...overrides
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.tokens = new Map([
    [1n, token(1n)],
    [2n, token(2n, { idToken: null })]
  ]);
  mocks.configs = [
    { id: 'sac_1', tokenOid: 1n },
    { id: 'sac_2', tokenOid: 2n }
  ];
  mocks.resolveIdTokenIdentity.mockResolvedValue({ sub: 'user-1', source: 'id_token' });
  mocks.upsertProfile.mockResolvedValue({ oid: 99n });
});

describe('serverAuthConfigService.getManyServerAuthConfigsGlobal', () => {
  it('leaves stored profiles alone unless asked to resolve missing ones', async () => {
    let configs = await serverAuthConfigService.getManyServerAuthConfigsGlobal({
      serverAuthConfigIds: ['sac_1', 'sac_2']
    });

    expect(configs[0]!.remoteOAuthConnectionAuthToken?.connectionProfile).toBeNull();
    expect(mocks.resolveIdTokenIdentity).not.toHaveBeenCalled();
  });

  // The integrations backfill can run before Shuttle's own profile backfill reached a token;
  // it must still see the profile the id_token carries instead of reporting it unsupported.
  it('resolves a missing profile from the stored id_token before answering', async () => {
    let configs = await serverAuthConfigService.getManyServerAuthConfigsGlobal({
      serverAuthConfigIds: ['sac_1', 'sac_2'],
      resolveMissingProfiles: true
    });

    expect(configs[0]!.remoteOAuthConnectionAuthToken?.connectionProfile).toEqual({
      oid: 99n,
      sub: 'user-1'
    });
    expect(configs[1]!.remoteOAuthConnectionAuthToken?.connectionProfile).toBeNull();
    expect(mocks.resolveIdTokenIdentity).toHaveBeenCalledTimes(1);
    expect(mocks.upsertProfile).toHaveBeenCalledWith(
      expect.objectContaining({ keepExisting: true })
    );
  });

  it('does not touch tokens that already have a profile', async () => {
    mocks.tokens.get(1n)!.connectionProfileOid = 5n;

    await serverAuthConfigService.getManyServerAuthConfigsGlobal({
      serverAuthConfigIds: ['sac_1'],
      resolveMissingProfiles: true
    });

    expect(mocks.resolveIdTokenIdentity).not.toHaveBeenCalled();
  });
});
