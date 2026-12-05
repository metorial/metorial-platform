import { describe, expect, it } from 'vitest';
import { db as testDb, getId } from '@mtsrc/mcp-runtime-db';
import { remoteOAuthConnectionProfileService } from '@mtsrc/mcp-runtime-module-oauth';
import { shuttleClient } from './client';
import { fixtures } from './fixtures';

let createRemoteConnection = async (f: ReturnType<typeof fixtures>) => {
  let tenant = await f.tenant.default();
  let server = await f.server.default({ tenantOid: tenant.oid });

  let config = await testDb.remoteOAuthConfig.create({
    data: {
      ...getId('remoteOAuthConfig'),
      config: {
        authorization_endpoint: 'https://idp.example.com/authorize',
        token_endpoint: 'https://idp.example.com/token'
      },
      providerName: 'example.com',
      providerUrl: 'https://idp.example.com',
      serverOid: server.oid
    }
  });

  let connection = await testDb.remoteOAuthConnection.create({
    data: {
      ...getId('remoteOAuthConnection'),
      status: 'active',
      discoveryStatus: 'succeeded',
      providerName: 'example.com',
      providerUrl: 'https://idp.example.com',
      configOid: config.oid,
      tenantOid: tenant.oid,
      serverOid: server.oid
    }
  });

  return { tenant, server, config, connection };
};

let createAuthConfig = async (
  f: ReturnType<typeof fixtures>,
  d: Awaited<ReturnType<typeof createRemoteConnection>> & {
    profileOid?: bigint;
    idToken?: string;
  }
) => {
  let secret = await f.secret.default({ tenantOid: d.tenant.oid });

  let token = await testDb.remoteOAuthConnectionAuthToken.create({
    data: {
      ...getId('remoteOAuthConnectionAuthToken'),
      source: 'oauth',
      idToken: d.idToken,
      secretOid: secret.oid,
      configOid: d.config.oid,
      serverOid: d.server.oid,
      tenantOid: d.tenant.oid,
      connectionOid: d.connection.oid,
      connectionProfileOid: d.profileOid
    }
  });

  return await f.serverAuthConfig.default({
    serverOid: d.server.oid,
    tenantOid: d.tenant.oid,
    overrides: {
      remoteOAuthConnectionOid: d.connection.oid,
      remoteOAuthConnectionAuthTokenOid: token.oid
    }
  });
};

describe('remote OAuth connection profiles E2E', () => {
  let f = fixtures(testDb);

  it('reuses the profile for a re-auth with the same sub and refreshes display fields', async () => {
    let setup = await createRemoteConnection(f);

    let first = await remoteOAuthConnectionProfileService.upsertProfile({
      connection: setup.connection,
      identity: {
        source: 'id_token',
        sub: 'user-1',
        name: 'Ada',
        email: 'ada@old.example.com',
        imageUrl: 'https://cdn.example.com/old.png',
        rawProfile: { sub: 'user-1' }
      }
    });

    let second = await remoteOAuthConnectionProfileService.upsertProfile({
      connection: setup.connection,
      identity: {
        source: 'userinfo',
        sub: 'user-1',
        name: 'Ada Lovelace',
        email: 'ada@new.example.com',
        imageUrl: 'https://cdn.example.com/new.png',
        rawProfile: { sub: 'user-1', name: 'Ada Lovelace' }
      }
    });

    expect(second.oid).toBe(first.oid);

    let stored = await testDb.remoteOAuthConnectionProfile.findMany({
      where: { connectionOid: setup.connection.oid }
    });
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      sub: 'user-1',
      source: 'userinfo',
      name: 'Ada Lovelace',
      email: 'ada@new.example.com',
      imageUrl: 'https://cdn.example.com/new.png',
      rawProfile: { sub: 'user-1', name: 'Ada Lovelace' }
    });
  });

  it('keeps known display fields when a re-auth source omits them', async () => {
    let setup = await createRemoteConnection(f);

    await remoteOAuthConnectionProfileService.upsertProfile({
      connection: setup.connection,
      identity: {
        source: 'userinfo',
        sub: 'user-2',
        name: 'Grace',
        email: 'grace@example.com',
        imageUrl: null,
        rawProfile: {}
      }
    });

    let refreshed = await remoteOAuthConnectionProfileService.upsertProfile({
      connection: setup.connection,
      identity: {
        source: 'access_token',
        sub: 'user-2',
        name: null,
        email: null,
        imageUrl: null,
        rawProfile: {}
      }
    });

    expect(refreshed).toMatchObject({ name: 'Grace', email: 'grace@example.com' });
  });

  it('creates a separate profile for a different sub on the same connection', async () => {
    let setup = await createRemoteConnection(f);

    let a = await remoteOAuthConnectionProfileService.upsertProfile({
      connection: setup.connection,
      identity: {
        source: 'userinfo',
        sub: 'user-a',
        name: null,
        email: null,
        imageUrl: null,
        rawProfile: {}
      }
    });
    let b = await remoteOAuthConnectionProfileService.upsertProfile({
      connection: setup.connection,
      identity: {
        source: 'userinfo',
        sub: 'user-b',
        name: null,
        email: null,
        imageUrl: null,
        rawProfile: {}
      }
    });

    expect(b.oid).not.toBe(a.oid);
  });
});

describe('serverAuthConfig profiles E2E', () => {
  let f = fixtures(testDb);

  it('links concurrent legacy tokens for the same subject to a single profile', async () => {
    let setup = await createRemoteConnection(f);
    let idToken = [
      Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url'),
      Buffer.from(JSON.stringify({ sub: 'legacy-user', name: 'Legacy' })).toString(
        'base64url'
      ),
      ''
    ].join('.');
    let configs = await Promise.all(
      Array.from({ length: 4 }, () => createAuthConfig(f, { ...setup, idToken }))
    );

    let responses = await Promise.all(
      configs.map(config =>
        shuttleClient.serverAuthConfig.getMany({
          serverAuthConfigIds: [config.id],
          resolveMissingProfiles: true
        })
      )
    );

    for (let response of responses) {
      expect(response.items).toMatchObject([
        { profileStatus: 'resolved', profile: { id: 'legacy-user' } }
      ]);
    }

    let profiles = await testDb.remoteOAuthConnectionProfile.findMany({
      where: { connectionOid: setup.connection.oid, sub: 'legacy-user' },
      include: { tokens: true }
    });
    expect(profiles).toHaveLength(1);
    expect(profiles[0]?.tokens).toHaveLength(configs.length);
  });

  it('returns the profile and profile status from get and getMany', async () => {
    let setup = await createRemoteConnection(f);

    let profile = await remoteOAuthConnectionProfileService.upsertProfile({
      connection: setup.connection,
      identity: {
        source: 'id_token',
        sub: 'user-3',
        name: 'Linus',
        email: 'linus@example.com',
        imageUrl: 'https://cdn.example.com/linus.png',
        rawProfile: { sub: 'user-3', email: 'linus@example.com' }
      }
    });

    let withProfile = await createAuthConfig(f, { ...setup, profileOid: profile.oid });
    let withoutProfile = await createAuthConfig(f, setup);
    let manual = await f.serverAuthConfig.default({
      serverOid: setup.server.oid,
      tenantOid: setup.tenant.oid
    });

    let single = await shuttleClient.serverAuthConfig.get({
      tenantId: setup.tenant.id,
      serverAuthConfigId: withProfile.id
    });
    expect(single).toMatchObject({
      profileStatus: 'resolved',
      profile: {
        id: 'user-3',
        source: 'id_token',
        name: 'Linus',
        email: 'linus@example.com',
        imageUrl: 'https://cdn.example.com/linus.png',
        data: { sub: 'user-3', email: 'linus@example.com' }
      }
    });

    let many = await shuttleClient.serverAuthConfig.getMany({
      serverAuthConfigIds: [withProfile.id, withoutProfile.id, manual.id, 'missing_id']
    });
    let byId = new Map(many.items.map(item => [item.id, item]));

    expect(many.items).toHaveLength(3);
    expect(byId.get(withProfile.id)).toMatchObject({
      profileStatus: 'resolved',
      profile: { id: 'user-3' }
    });
    expect(byId.get(withoutProfile.id)).toMatchObject({
      profileStatus: 'unsupported',
      profile: null
    });
    expect(byId.get(manual.id)).toMatchObject({ profileStatus: 'unsupported', profile: null });
  });
});
