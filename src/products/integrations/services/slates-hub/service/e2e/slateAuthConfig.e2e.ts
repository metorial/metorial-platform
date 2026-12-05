import { uniqueId } from '@lowerdeck/testing-tools';
import { describe, expect, it } from 'vitest';
import { SlateAuthConfigType } from '@mtsrc/slates-hub-db/client';
import { slatesHubClient } from './client';
import { fixtures } from './fixtures';
import { db as testDb } from '@mtsrc/slates-hub-db/db';

describe('slateAuthConfig:list E2E', () => {
  const f = fixtures(testDb);

  it('returns auth configs for a tenant', async () => {
    const { config, authMethod, tenant, slate } = await f.slateAuthConfig.complete();

    await f.slateAuthConfig.withSecret({
      tenantOid: tenant.oid,
      slateOid: slate.oid,
      authMethodOid: authMethod.oid
    });

    const result = await slatesHubClient.slateAuthConfig.list({
      tenantId: tenant.id,
      limit: 10
    });

    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toMatchObject({
      id: config.id,
      slateId: slate.id,
      status: 'active',
      error: null,
      profile: null,
      authMethod: {
        id: authMethod.id
      },
      oauthCredentials: null,
      tokenExpiresAt: null,
      createdAt: expect.any(Date),
      updatedAt: expect.any(Date)
    });
  });

  it('filters by slateIds', async () => {
    const {
      config: config1,
      tenant,
      slate: slate1
    } = await f.slateAuthConfig.complete({
      slateIdentifier: uniqueId('slate')
    });

    const { authMethod: authMethod2, slate: slate2 } = await f.slateAuthMethod.withSlate({
      slateIdentifier: uniqueId('slate')
    });
    const secret2 = await f.secret.default({ tenantOid: tenant.oid });
    await f.slateAuthConfig.default({
      slateOid: slate2.oid,
      tenantOid: tenant.oid,
      authMethodOid: authMethod2.oid,
      secretOid: secret2.oid
    });

    const result = await slatesHubClient.slateAuthConfig.list({
      tenantId: tenant.id,
      slateIds: [slate1.id],
      limit: 10
    });

    expect(result.items).toHaveLength(1);
    expect(result.items[0]!.id).toBe(config1.id);
  });
});

describe('slateAuthConfig:get E2E', () => {
  const f = fixtures(testDb);

  it('returns a single auth config by ID', async () => {
    const { config, tenant, slate } = await f.slateAuthConfig.complete({
      type: SlateAuthConfigType.manual
    });

    const result = await slatesHubClient.slateAuthConfig.get({
      tenantId: tenant.id,
      slateAuthConfigId: config.id
    });

    expect(result).toMatchObject({
      id: config.id,
      slateId: slate.id
    });
  });
});

describe('slateAuthConfig:getMany E2E', () => {
  const f = fixtures(testDb);

  it('returns multiple auth configs by IDs', async () => {
    const tenant = await f.tenant.default();
    const { authMethod, slate } = await f.slateAuthMethod.withSlate();

    const config1 = await f.slateAuthConfig.withSecret({
      tenantOid: tenant.oid,
      slateOid: slate.oid,
      authMethodOid: authMethod.oid
    });
    const config2 = await f.slateAuthConfig.withSecret({
      tenantOid: tenant.oid,
      slateOid: slate.oid,
      authMethodOid: authMethod.oid
    });

    const result = await slatesHubClient.slateAuthConfig.getMany({
      tenantId: tenant.id,
      slateAuthConfigIds: [config1.id, config2.id]
    });

    expect(result).toMatchObject([{ id: config1.id }, { id: config2.id }]);
  });
});

describe('slateAuthConfig:resolveProfile E2E', () => {
  let f = fixtures(testDb);

  it('marks a pending config unsupported when the auth method has no getProfile', async () => {
    let { config, tenant } = await f.slateAuthConfig.complete();

    let result = await slatesHubClient.slateAuthConfig.resolveProfile({
      tenantId: tenant.id,
      slateAuthConfigId: config.id
    });

    expect(result).toMatchObject({
      id: config.id,
      profileStatus: 'unsupported',
      profile: null
    });

    let events = await slatesHubClient.slateAuthConfigEvent.list({
      tenantId: tenant.id,
      authConfigIds: [config.id],
      limit: 10
    });

    expect(events.items).toHaveLength(1);
    expect(events.items[0]).toMatchObject({
      type: 'profile_updated',
      authConfigId: config.id,
      profileStatus: 'unsupported',
      profile: null
    });
  });

  it('is idempotent and emits no further events', async () => {
    let { config, tenant } = await f.slateAuthConfig.complete();

    await slatesHubClient.slateAuthConfig.resolveProfile({
      tenantId: tenant.id,
      slateAuthConfigId: config.id
    });
    let again = await slatesHubClient.slateAuthConfig.resolveProfile({
      tenantId: tenant.id,
      slateAuthConfigId: config.id
    });

    expect(again.profileStatus).toBe('unsupported');

    let events = await slatesHubClient.slateAuthConfigEvent.list({
      tenantId: tenant.id,
      authConfigIds: [config.id],
      limit: 10
    });

    expect(events.items).toHaveLength(1);
  });

  it('returns an already resolved profile without refetching', async () => {
    let { config, tenant } = await f.slateAuthConfig.complete({
      configOverrides: {
        profile: { id: 'U1', email: 'user@example.com', name: 'User' },
        profileUid: 'U1',
        profileEmail: 'user@example.com',
        profileName: 'User',
        profileImageUrl: 'https://example.com/u1.png',
        profileStatus: 'resolved'
      }
    });

    let result = await slatesHubClient.slateAuthConfig.resolveProfile({
      tenantId: tenant.id,
      slateAuthConfigId: config.id
    });

    expect(result).toMatchObject({
      profileStatus: 'resolved',
      profile: {
        id: 'U1',
        email: 'user@example.com',
        name: 'User',
        imageUrl: 'https://example.com/u1.png'
      }
    });

    let events = await slatesHubClient.slateAuthConfigEvent.list({
      tenantId: tenant.id,
      authConfigIds: [config.id],
      limit: 10
    });

    expect(events.items).toHaveLength(0);
  });
});
