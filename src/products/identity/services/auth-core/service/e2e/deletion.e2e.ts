import { eventually, uniqueId } from '@lowerdeck/testing-tools';
import { describe, expect, it } from 'vitest';
import { db } from '@mtsrc/auth-core-db';
import { ares } from './client';
import { createApp, expectRpcStatus, REDIRECT_URL, signUp } from './fixtures';

let purgeTimeout = { timeoutMs: 90_000, intervalMs: 1_000 };

let createTenant = (appId: string) =>
  ares.ssoV2.tenants.create({ appId, name: uniqueId('tenant'), enrollment: 'app' });

describe('ares sso tenant delete', () => {
  it('returns deleted for an unknown tenant', async () => {
    await expect(ares.ssoV2.tenants.delete({ tenantId: 'ssot_missing' })).resolves.toEqual({
      status: 'deleted'
    });
  });

  it('hides the tenant right away and removes it once purged', async () => {
    let app = await createApp();
    let tenant = await createTenant(app.id);

    await expect(ares.ssoV2.tenants.delete({ tenantId: tenant.id })).resolves.toEqual({
      status: 'deleting'
    });
    await expectRpcStatus(ares.ssoV2.tenants.get({ tenantId: tenant.id }), 404);

    let listed = await ares.ssoV2.tenants.list({ appId: app.id, limit: 100 });
    expect(listed.items.map(item => item.id)).not.toContain(tenant.id);

    await eventually(async () => {
      expect(await ares.ssoV2.tenants.delete({ tenantId: tenant.id })).toEqual({
        status: 'deleted'
      });
    }, purgeTimeout);
    expect(await db.ssoTenant.findUnique({ where: { id: tenant.id } })).toBeNull();
  });
});

describe('ares app delete', () => {
  it('returns deleted for an unknown app', async () => {
    await expect(ares.app.delete({ appId: 'app_missing' })).resolves.toEqual({
      status: 'deleted'
    });
  });

  it('blocks the app, refuses to recreate its slug and purges its data', async () => {
    let slug = uniqueId('app').toLowerCase();
    let app = await ares.app.upsert({ defaultRedirectUrl: REDIRECT_URL, slug });
    let tenant = await createTenant(app.id);
    await signUp(app);

    await expect(ares.app.delete({ appId: app.id })).resolves.toEqual({ status: 'deleting' });

    await expectRpcStatus(ares.app.get({ id: app.id }), 410);
    await expectRpcStatus(ares.app.upsert({ defaultRedirectUrl: REDIRECT_URL, slug }), 410);

    await eventually(async () => {
      expect(await ares.app.delete({ appId: app.id })).toEqual({ status: 'deleted' });
    }, purgeTimeout);

    let row = await db.app.findUniqueOrThrow({ where: { id: app.id } });
    expect(row.status).toBe('deleted');
    expect(row.purgedAt).toBeInstanceOf(Date);
    expect(row.slug).toBe(slug);

    expect(await db.ssoTenant.findUnique({ where: { id: tenant.id } })).toBeNull();
    expect(await db.user.count({ where: { appOid: row.oid } })).toBe(0);
    expect(await db.userEmail.count({ where: { appOid: row.oid } })).toBe(0);
    expect(await db.authIntent.count({ where: { appOid: row.oid } })).toBe(0);
    expect(await db.authDeviceUserSession.count({ where: { appOid: row.oid } })).toBe(0);
    expect(await db.tenant.count({ where: { appOid: row.oid } })).toBe(0);

    await expectRpcStatus(ares.app.upsert({ defaultRedirectUrl: REDIRECT_URL, slug }), 410);
  });
});
