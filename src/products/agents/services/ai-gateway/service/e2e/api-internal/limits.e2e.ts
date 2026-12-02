import { expectServiceError, uniqueId } from '@metorial/e2e';
import { catalogModels } from '@mtsrc/ai-gateway-testing';
import { describe, expect, it } from 'vitest';
import { gateway } from '../support/client';
import {
  chat,
  createLimit,
  createTenant,
  createToken,
  ensureConsumer,
  useCatalog,
  useUpstream
} from '../support/fixtures';

describe('ai-gateway limit api', () => {
  useCatalog();
  useUpstream();

  describe('records', () => {
    it('creates, reads, updates and deletes an instance limit', async () => {
      let tenant = await createTenant();

      let created = await createLimit(tenant, {
        name: 'Daily requests',
        metric: 'requests',
        amount: 100,
        interval: '1h',
        mode: 'monitor'
      });
      expect(created).toMatchObject({
        object: 'ai_gateway#limit',
        name: 'Daily requests',
        scope: 'instance',
        token: null,
        consumerRef: null,
        metric: 'requests',
        amount: 100,
        interval: '1h',
        mode: 'monitor',
        alertCount: 0,
        usage: { used: 0 }
      });

      expect(await gateway.limit.get({ ...tenant.scope, limitId: created.id })).toMatchObject({
        id: created.id
      });

      let updated = await gateway.limit.update({
        ...tenant.scope,
        limitId: created.id,
        name: null,
        amount: 250,
        mode: 'enforce'
      });
      expect(updated).toMatchObject({ name: null, amount: 250, mode: 'enforce' });

      await gateway.limit.delete({ ...tenant.scope, limitId: created.id });
      await expectServiceError(
        gateway.limit.get({ ...tenant.scope, limitId: created.id }),
        'not_found'
      );
    });

    it('defaults to enforcing', async () => {
      let tenant = await createTenant();

      let limit = await createLimit(tenant, { metric: 'tokens', amount: 5 });

      expect(limit.mode).toBe('enforce');
    });

    it('rejects a second limit with the same metric, interval and mode for one owner', async () => {
      let tenant = await createTenant();
      await createLimit(tenant, { metric: 'requests', interval: '1d', mode: 'enforce' });

      await expectServiceError(
        createLimit(tenant, { metric: 'requests', interval: '1d', mode: 'enforce' }),
        'conflict'
      );
      await createLimit(tenant, { metric: 'requests', interval: '1d', mode: 'monitor' });
      await createLimit(tenant, { metric: 'requests', interval: '1h', mode: 'enforce' });
    });

    it('rejects an update that collides with another limit of the owner', async () => {
      let tenant = await createTenant();
      await createLimit(tenant, { metric: 'requests', interval: '1d' });
      let other = await createLimit(tenant, { metric: 'requests', interval: '1h' });

      await expectServiceError(
        gateway.limit.update({ ...tenant.scope, limitId: other.id, interval: '1d' }),
        'conflict'
      );
    });

    it('rejects invalid amounts', async () => {
      let tenant = await createTenant();

      await expect(createLimit(tenant, { amount: 0 })).rejects.toThrow();
      await expect(createLimit(tenant, { amount: -1 })).rejects.toThrow();
    });

    it('keeps limits apart per instance', async () => {
      let [a, b] = await Promise.all([createTenant(), createTenant()]);
      let limit = await createLimit(a);

      expect((await gateway.limit.list({ ...b.scope })).items).toEqual([]);
      await expectServiceError(
        gateway.limit.get({ ...b.scope, limitId: limit.id }),
        'not_found'
      );
    });
  });

  describe('owners', () => {
    it('requires the owner id that matches the scope', async () => {
      let tenant = await createTenant();

      await expect(
        createLimit(tenant, { owner: { scope: 'token' } as any })
      ).rejects.toThrow();
      await expect(
        createLimit(tenant, { owner: { scope: 'consumer' } as any })
      ).rejects.toThrow();
    });

    it('limits a known consumer and refuses unknown ones', async () => {
      let tenant = await createTenant();
      let consumerRef = uniqueId('consumer');

      await expectServiceError(
        createLimit(tenant, { owner: { scope: 'consumer', consumerRef } }),
        'not_found'
      );

      await ensureConsumer(tenant, consumerRef);
      let limit = await createLimit(tenant, {
        owner: { scope: 'consumer', consumerRef },
        metric: 'spend_usd',
        amount: 5,
        interval: '1mo',
        mode: 'monitor'
      });

      expect(limit).toMatchObject({ scope: 'consumer', consumerRef, token: null });
    });

    it('limits a token of the same instance only', async () => {
      let [a, b] = await Promise.all([createTenant(), createTenant()]);
      let token = await createToken(a);

      let limit = await createLimit(a, { owner: { scope: 'token', tokenId: token.id } });
      expect(limit).toMatchObject({
        scope: 'token',
        token: { id: token.id, name: token.name },
        consumerRef: null
      });

      await expectServiceError(
        createLimit(b, { owner: { scope: 'token', tokenId: token.id } }),
        'not_found'
      );
    });

    it('allows the same limit for different owners', async () => {
      let tenant = await createTenant();
      let [first, second] = await Promise.all([createToken(tenant), createToken(tenant)]);

      await createLimit(tenant);
      await createLimit(tenant, { owner: { scope: 'token', tokenId: first.id } });
      await createLimit(tenant, { owner: { scope: 'token', tokenId: second.id } });
    });

    it('creates the limits sent with a token as token limits', async () => {
      let tenant = await createTenant();

      let token = await createToken(tenant, {
        limits: [
          { metric: 'requests', amount: 10, interval: '1m' },
          { metric: 'tokens', amount: 1000, interval: '1d', mode: 'monitor' }
        ]
      });

      let limits = await gateway.limit.list({ ...tenant.scope, tokenIds: [token.id] });
      expect(limits.items).toHaveLength(2);
      expect(limits.items.every(limit => limit.token?.id == token.id)).toBe(true);
    });

    it('creates no token when one of its limits is invalid', async () => {
      let tenant = await createTenant();
      let name = uniqueId('atomic');

      await expect(
        createToken(tenant, {
          name,
          limits: [
            { metric: 'requests', amount: 10, interval: '1m' },
            { metric: 'requests', amount: 10, interval: '1m' }
          ]
        })
      ).rejects.toThrow();

      let tokens = await gateway.gatewayToken.list({
        organizationId: tenant.organization.id,
        instanceId: tenant.instance.id
      });
      expect(tokens.items.filter(token => token.name == name)).toEqual([]);
    });
  });

  describe('listing', () => {
    it('keeps token and consumer limits out of the default list', async () => {
      let tenant = await createTenant();
      await ensureConsumer(tenant, 'csm_1');
      let token = await createToken(tenant);

      let instance = await createLimit(tenant);
      let tokenLimit = await createLimit(tenant, {
        owner: { scope: 'token', tokenId: token.id }
      });
      let consumerLimit = await createLimit(tenant, {
        owner: { scope: 'consumer', consumerRef: 'csm_1' }
      });

      let idsOf = async (input: Partial<Parameters<typeof gateway.limit.list>[0]> = {}) =>
        (await gateway.limit.list({ ...tenant.scope, ...input })).items.map(limit => limit.id);

      expect(await idsOf()).toEqual([instance.id]);
      expect(await idsOf({ tokenIds: [token.id] })).toEqual([tokenLimit.id]);
      expect(await idsOf({ consumerRefs: ['csm_1'] })).toEqual([consumerLimit.id]);
      expect((await idsOf({ scopes: ['instance', 'token', 'consumer'] })).sort()).toEqual(
        [instance.id, tokenLimit.id, consumerLimit.id].sort()
      );
      expect(await idsOf({ ids: [tokenLimit.id] })).toEqual([tokenLimit.id]);
    });

    it('filters by metric and mode', async () => {
      let tenant = await createTenant();
      let requests = await createLimit(tenant, { metric: 'requests', mode: 'enforce' });
      let tokens = await createLimit(tenant, { metric: 'tokens', mode: 'monitor' });

      let list = async (input: Partial<Parameters<typeof gateway.limit.list>[0]>) =>
        (await gateway.limit.list({ ...tenant.scope, ...input })).items.map(limit => limit.id);

      expect(await list({ metrics: ['requests'] })).toEqual([requests.id]);
      expect(await list({ modes: ['monitor'] })).toEqual([tokens.id]);
      expect((await list({ metrics: ['requests', 'tokens'] })).sort()).toEqual(
        [requests.id, tokens.id].sort()
      );
    });

    it('paginates', async () => {
      let tenant = await createTenant();
      await createLimit(tenant, { metric: 'requests' });
      await createLimit(tenant, { metric: 'tokens' });
      await createLimit(tenant, { metric: 'spend_usd' });

      let first = await gateway.limit.list({ ...tenant.scope, limit: 2 });
      expect(first.items).toHaveLength(2);
      expect(first.pagination.has_more_after).toBe(true);

      let second = await gateway.limit.list({
        ...tenant.scope,
        limit: 2,
        after: first.items[1]!.id
      });
      expect(second.items).toHaveLength(1);
    });
  });

  describe('usage', () => {
    it('reads usage of limits and of the plan in one call', async () => {
      let tenant = await createTenant();
      await gateway.platformLimit.sync({
        projectId: tenant.project.id,
        limits: [{ metric: 'requests', amount: 1000, intervalSeconds: 86_400 }]
      });
      await ensureConsumer(tenant, 'csm_1');

      let token = await createToken(tenant, { consumerRef: 'csm_1' });
      let instance = await createLimit(tenant, {
        metric: 'requests',
        amount: 100,
        interval: '1h',
        mode: 'monitor'
      });
      let tokenLimit = await createLimit(tenant, {
        owner: { scope: 'token', tokenId: token.id },
        metric: 'requests',
        amount: 10,
        interval: '1m'
      });
      let consumerLimit = await createLimit(tenant, {
        owner: { scope: 'consumer', consumerRef: 'csm_1' },
        metric: 'tokens',
        amount: 10_000
      });

      expect((await chat(token.secret, catalogModels.haiku)).status).toBe(200);
      expect((await chat(token.secret, catalogModels.haiku)).status).toBe(200);

      let usage = await gateway.limits.usage({
        ...tenant.scope,
        limitIds: [instance.id, tokenLimit.id, consumerLimit.id, 'aglm_unknown']
      });

      expect(usage.limits[instance.id]).toMatchObject({
        limitId: instance.id,
        metric: 'requests',
        amount: 100,
        interval: '1h',
        mode: 'monitor',
        used: 2
      });
      expect(usage.limits[tokenLimit.id]).toMatchObject({
        interval: '1m',
        mode: 'enforce',
        used: 2
      });
      expect(usage.limits[consumerLimit.id]!.used).toBeGreaterThan(0);
      expect(usage.limits['aglm_unknown']).toBeUndefined();
      expect(usage.project).toMatchObject([
        { limitId: null, metric: 'requests', interval: null, used: 2 }
      ]);

      let entry = usage.limits[tokenLimit.id]!;
      expect(new Date(entry.resetsAt).getTime() - new Date(entry.windowStart).getTime()).toBe(
        60_000
      );
    });

    it('includes the usage in the limit itself', async () => {
      let tenant = await createTenant();
      let token = await createToken(tenant);
      let limit = await createLimit(tenant, { metric: 'requests', amount: 10 });

      await chat(token.secret, catalogModels.haiku);

      expect(await gateway.limit.get({ ...tenant.scope, limitId: limit.id })).toMatchObject({
        usage: { limitId: limit.id, used: 1, amount: 10 }
      });
    });
  });
});
