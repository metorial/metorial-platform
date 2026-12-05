import { uniqueId } from '@lowerdeck/testing-tools';
import { describe, expect, it } from 'vitest';
import { db } from '../src/db';
import { markTenantPurged, purgeDeletedTenantPhases } from '../src/queues/purgeDeletedTenant';
import { nebula } from './client';
import { createSecret, registerConsumer } from './fixtures';

let runPurge = async (tenantId: string) => {
  let tenant = await db.tenant.findUniqueOrThrow({ where: { id: tenantId } });

  for (let phase of purgeDeletedTenantPhases) {
    let cursor: string | undefined;
    let hasMore = true;

    while (hasMore) {
      let result = await phase.run(tenant, cursor);
      hasMore = result.hasMore;
      cursor = result.cursor;
    }
  }

  await markTenantPurged(tenant);
};

describe('nebula tenant delete', () => {
  it('returns deleted for an unknown tenant', async () => {
    await expect(nebula.tenant.delete({ tenantId: uniqueId('missing') })).resolves.toEqual({
      status: 'deleted'
    });
  });

  it('blocks the tenant, refuses re-creation and purges all tenant data', async () => {
    let identifier = uniqueId('tenant');
    let tenant = await nebula.tenant.upsert({ identifier, name: 'Doomed Tenant' });
    let registration = await registerConsumer('worker');
    let secret = await createSecret({
      tenantId: tenant.id,
      consumerToken: registration.token,
      proof: { binding: 'delete' }
    });
    await nebula.secret.use({
      tenantId: tenant.id,
      consumerToken: registration.token,
      secretId: secret.id,
      proof: { binding: 'delete' },
      note: 'Read before delete'
    });

    await expect(nebula.tenant.delete({ tenantId: identifier })).resolves.toEqual({
      status: 'deleting'
    });
    await expect(nebula.tenant.delete({ tenantId: tenant.id })).resolves.toEqual({
      status: 'deleting'
    });

    await expect(nebula.tenant.get({ tenantId: tenant.id })).rejects.toThrow(
      'tenant has been deleted'
    );
    await expect(
      nebula.tenant.upsert({ identifier, name: 'Resurrected Tenant' })
    ).rejects.toThrow('tenant has been deleted');

    await runPurge(tenant.id);

    let stored = await db.tenant.findUniqueOrThrow({ where: { id: tenant.id } });
    expect(stored.status).toBe('deleted');
    expect(stored.purgedAt).toBeInstanceOf(Date);
    expect(stored.name).toBe(tenant.id);

    let where = { tenantOid: stored.oid };
    expect(await db.secret.count({ where })).toBe(0);
    expect(await db.secretVersion.count({ where })).toBe(0);
    expect(await db.secretUse.count({ where })).toBe(0);
    expect(await db.key.count({ where })).toBe(0);
    expect(await db.keyProvider.count({ where })).toBe(0);

    await expect(nebula.tenant.delete({ tenantId: identifier })).resolves.toEqual({
      status: 'deleted'
    });
  });
});
