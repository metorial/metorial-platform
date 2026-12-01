import { expectServiceError, uniqueId } from '@metorial/e2e';
import { db } from '@mtsrc/ai-gateway-db';
import { catalogModels } from '@mtsrc/ai-gateway-testing';
import { describe, expect, it } from 'vitest';
import { gateway } from '../support/client';
import {
  chat,
  createTenant,
  createToken,
  ensureConsumer,
  useCatalog,
  useUpstream
} from '../support/fixtures';

describe('ai-gateway consumer api', () => {
  useCatalog();
  useUpstream();

  it('upserts a consumer once per instance and ref', async () => {
    let tenant = await createTenant();
    let ref = uniqueId('csm');

    let first = await ensureConsumer(tenant, ref);
    let second = await gateway.consumer.upsert({
      ...tenant.scope,
      ref,
      parentRef: first.parentRef,
      name: 'Renamed',
      email: 'renamed@example.com'
    });

    expect(second).toMatchObject({
      object: 'ai_gateway#consumer',
      id: first.id,
      ref,
      name: 'Renamed',
      email: 'renamed@example.com',
      deletedAt: null
    });
  });

  it('only updates consumers the gateway already knows', async () => {
    let tenant = await createTenant();
    let ref = uniqueId('csm');

    let parentRef = uniqueId('parent');
    let input = { ...tenant.scope, ref, parentRef, name: 'Known', email: 'k@x.io' };

    expect(await gateway.consumer.update(input)).toMatchObject({ updated: 0 });
    expect(await db.consumer.findFirst({ where: { ref } })).toBeNull();

    await ensureConsumer(tenant, ref);
    expect(await gateway.consumer.update(input)).toMatchObject({ updated: 1 });
    expect(await db.consumer.findFirstOrThrow({ where: { ref } })).toMatchObject({
      parentRef,
      name: 'Known'
    });

    let listed = await gateway.consumer.list({ parentRef });
    expect(listed.items).toEqual([
      expect.objectContaining({
        ref,
        instanceRef: tenant.instance.ref,
        organizationRef: tenant.organization.ref
      })
    ]);
  });

  it('refuses tokens for consumers it does not know', async () => {
    let tenant = await createTenant();

    await expectServiceError(
      gateway.gatewayToken.create({
        ...tenant.scope,
        name: 'Unknown consumer',
        consumerRef: uniqueId('csm')
      }),
      'not_found'
    );
  });

  it('revokes tokens and disables spend alerts of deleted consumers', async () => {
    let tenant = await createTenant();
    let ref = uniqueId('csm');
    let parentRef = uniqueId('parent');

    await ensureConsumer(tenant, ref, parentRef);
    let token = await createToken(tenant, { consumerRef: ref });
    expect((await chat(token.secret, catalogModels.haiku)).status).toBe(200);

    await gateway.consumerLimits.set({
      ...tenant.scope,
      consumerRef: ref,
      limits: [
        { id: 'budget', metric: 'spend_usd', amount: 5, interval: '1mo', mode: 'monitor' }
      ]
    });
    let alert = await gateway.spendAlert.create({
      ...tenant.scope,
      scope: 'consumer',
      consumerRef: ref,
      limitId: 'budget',
      thresholds: [80]
    });

    expect(await gateway.consumer.delete({ ...tenant.scope, ref })).toMatchObject({
      deleted: 1
    });
    expect(await gateway.consumer.delete({ ...tenant.scope, ref })).toMatchObject({
      deleted: 0
    });

    expect((await chat(token.secret, catalogModels.haiku)).status).toBe(401);
    expect(
      (await gateway.spendAlert.get({ ...tenant.scope, spendAlertId: alert.id })).enabled
    ).toBe(false);

    let deleted = await db.consumer.findFirstOrThrow({ where: { ref } });
    expect(deleted.deletedAt).toBeTruthy();
    expect(deleted.name).toBe(`Consumer ${ref}`);
    expect((await gateway.consumer.list({ parentRef })).items).toEqual([]);

    await expectServiceError(
      gateway.gatewayToken.create({ ...tenant.scope, name: 'Again', consumerRef: ref }),
      'not_found'
    );
  });

  it('restores a deleted consumer when it is upserted again', async () => {
    let tenant = await createTenant();
    let ref = uniqueId('csm');
    await ensureConsumer(tenant, ref);
    await gateway.consumer.delete({ ...tenant.scope, ref });

    let restored = await ensureConsumer(tenant, ref);
    expect(restored.deletedAt).toBeNull();
    await createToken(tenant, { consumerRef: ref });
  });
});
