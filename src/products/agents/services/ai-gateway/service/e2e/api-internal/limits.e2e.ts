import { expectServiceError, uniqueId } from '@metorial/e2e';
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

describe('ai-gateway limit api', () => {
  useCatalog();
  useUpstream();

  it('rejects limits without an id or with a duplicate id', async () => {
    let tenant = await createTenant();

    await expectServiceError(
      createToken(tenant, {
        limits: [{ metric: 'requests', amount: 1, interval: '1d', mode: 'enforce' } as any]
      }),
      'invalid_data'
    );
    await expectServiceError(
      createToken(tenant, {
        limits: [
          { id: 'same', metric: 'requests', amount: 1, interval: '1d', mode: 'enforce' },
          { id: 'same', metric: 'tokens', amount: 1, interval: '1d', mode: 'enforce' }
        ]
      }),
      'invalid_data'
    );
  });

  it('reads usage of the instance, tokens, consumers and plan in one call', async () => {
    let tenant = await createTenant({
      limits: [
        { id: 'inst', metric: 'requests', amount: 100, interval: '1h', mode: 'monitor' }
      ]
    });
    await gateway.platformLimit.sync({
      projectId: tenant.project.id,
      limits: [{ metric: 'requests', amount: 1000, intervalSeconds: 86_400 }]
    });
    await ensureConsumer(tenant, 'csm_1');
    await gateway.consumerLimits.set({
      ...tenant.scope,
      consumerRef: 'csm_1',
      limits: [
        { id: 'csm', metric: 'tokens', amount: 10_000, interval: '1d', mode: 'enforce' }
      ]
    });
    let token = await createToken(tenant, {
      consumerRef: 'csm_1',
      limits: [{ id: 'tok', metric: 'requests', amount: 10, interval: '1m', mode: 'enforce' }]
    });

    expect((await chat(token.secret, catalogModels.haiku)).status).toBe(200);
    expect((await chat(token.secret, catalogModels.haiku)).status).toBe(200);

    let usage = await gateway.limits.usage({
      ...tenant.scope,
      tokenIds: [token.id],
      consumerRefs: ['csm_1', 'csm_unknown']
    });

    expect(usage.instance).toMatchObject([
      {
        limitId: 'inst',
        metric: 'requests',
        amount: 100,
        interval: '1h',
        mode: 'monitor',
        used: 2
      }
    ]);
    expect(usage.tokens[token.id]).toMatchObject([
      { limitId: 'tok', interval: '1m', mode: 'enforce', used: 2 }
    ]);
    expect(usage.consumers.csm_1).toMatchObject([{ limitId: 'csm', metric: 'tokens' }]);
    expect(usage.consumers.csm_1![0]!.used).toBeGreaterThan(0);
    expect(usage.consumers.csm_unknown).toEqual([]);
    expect(usage.project).toMatchObject([
      { limitId: null, metric: 'requests', interval: null, used: 2 }
    ]);

    let [entry] = usage.tokens[token.id]!;
    expect(new Date(entry!.resetsAt).getTime() - new Date(entry!.windowStart).getTime()).toBe(
      60_000
    );
  });

  it('stores limits on a known consumer and clears them with an empty list', async () => {
    let tenant = await createTenant();
    let consumerRef = uniqueId('consumer');

    expect(await gateway.consumerLimits.get({ ...tenant.scope, consumerRef })).toMatchObject({
      object: 'ai_gateway#consumer_limits',
      consumerRef,
      limits: [],
      updatedAt: null
    });

    await expectServiceError(
      gateway.consumerLimits.set({ ...tenant.scope, consumerRef, limits: [] }),
      'not_found'
    );

    await ensureConsumer(tenant, consumerRef);

    let set = await gateway.consumerLimits.set({
      ...tenant.scope,
      consumerRef,
      limits: [
        { id: 'budget', metric: 'spend_usd', amount: 5, interval: '1mo', mode: 'monitor' }
      ]
    });
    expect(set.limits).toEqual([
      { id: 'budget', metric: 'spend_usd', amount: 5, interval: '1mo', mode: 'monitor' }
    ]);
    expect(set.updatedAt).toBeTruthy();

    let cleared = await gateway.consumerLimits.set({
      ...tenant.scope,
      consumerRef,
      limits: []
    });
    expect(cleared.limits).toEqual([]);
  });

  it('keeps consumer limits apart per instance', async () => {
    let [a, b] = await Promise.all([createTenant(), createTenant()]);
    await Promise.all([ensureConsumer(a, 'csm_1'), ensureConsumer(b, 'csm_1')]);

    await gateway.consumerLimits.set({
      ...a.scope,
      consumerRef: 'csm_1',
      limits: [{ id: 'daily', metric: 'requests', amount: 1, interval: '1d', mode: 'enforce' }]
    });

    expect(
      (await gateway.consumerLimits.get({ ...b.scope, consumerRef: 'csm_1' })).limits
    ).toEqual([]);
  });
});
