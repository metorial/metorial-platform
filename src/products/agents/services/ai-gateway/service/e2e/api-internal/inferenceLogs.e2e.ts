import { eventually, expectServiceError, uniqueId } from '@metorial/e2e';
import { catalogModels } from '@mtsrc/ai-gateway-testing';
import { describe, expect, it } from 'vitest';
import { gateway, openaiClient } from '../support/client';
import {
  chat,
  createConnection,
  createLimitedToken,
  createTenant,
  createToken,
  drain,
  failing,
  respondPerKey,
  useCatalog,
  useUpstream,
  type Tenant
} from '../support/fixtures';

describe('ai-gateway inference log api', () => {
  useCatalog();
  let upstream = useUpstream();

  let logsOf = async (
    tenant: Tenant,
    count: number,
    filter: NonNullable<Parameters<typeof gateway.inferenceLog.list>[0]['filter']> = {}
  ) => {
    let items: Awaited<ReturnType<typeof gateway.inferenceLog.list>>['items'] = [];

    await eventually(async () => {
      let page = await gateway.inferenceLog.list({
        organizationId: tenant.organization.id,
        instanceId: tenant.instance.id,
        filter
      });
      items = page.items;
      expect(items).toHaveLength(count);
    });

    return items;
  };

  it('records a successful request', async () => {
    let tenant = await createTenant();
    let token = await createToken(tenant, { consumerRef: 'user_7' });
    upstream.respond({
      steps: [{ type: 'text', text: 'Hello' }],
      usage: { input: 30, output: 10 }
    });

    await chat(
      token.secret,
      catalogModels.haiku,
      {},
      { 'x-metorial-metadata': '{"team":"search"}' }
    );
    let [log] = await logsOf(tenant, 1);

    expect(log).toMatchObject({
      object: 'ai_gateway#inference_log',
      organizationId: tenant.organization.id,
      projectId: tenant.project.id,
      instanceId: tenant.instance.id,
      token_id: token.id,
      consumerRef: 'user_7',
      source: 'api',
      actor_id: null,
      dialect: 'openai_chat',
      requested_model: catalogModels.haiku,
      model: { slug: catalogModels.haiku },
      metadata: { team: 'search' },
      status: 'succeeded',
      finish_reason: 'stop',
      error: null,
      virtual_model: null,
      has_content: false,
      replay_body: null
    });
    expect(log!.usage).toMatchObject({ input: { total: 30 }, output: { total: 10 } });
    expect(log!.timing.total_ms).toBeGreaterThanOrEqual(0);
    expect(new Date(log!.expires_at).getTime()).toBeGreaterThan(Date.now());
  });

  it('records playground requests with their source and actor', async () => {
    let tenant = await createTenant();
    let session = await gateway.gatewayToken.createPlaygroundSession({
      ...tenant.scope,
      actorRef: 'mem_1'
    });

    await chat(session.secret, catalogModels.haiku);
    let [log] = await logsOf(tenant, 1, { sources: ['playground'] });

    expect(log).toMatchObject({
      source: 'playground',
      actor_id: 'mem_1',
      token_id: session.id
    });
    expect(await logsOf(tenant, 0, { sources: ['api'] })).toEqual([]);
  });

  it('routes a playground session through its draft definition', async () => {
    let tenant = await createTenant();
    let virtualModel = await gateway.virtualModel.create({
      ...tenant.scope,
      slug: uniqueId('router').toLowerCase(),
      name: 'Router',
      definition: { rules: [], default: { models: [{ model: catalogModels.haiku }] } }
    });
    let session = await gateway.gatewayToken.createPlaygroundSession({
      ...tenant.scope,
      virtualModel: {
        id: virtualModel.id,
        draftDefinition: { rules: [], default: { models: [{ model: catalogModels.sonnet }] } }
      }
    });

    await chat(session.secret, virtualModel.slug);
    let [log] = await logsOf(tenant, 1);

    expect(log!.model).toMatchObject({ slug: catalogModels.sonnet });
    expect(log!.virtual_model).toMatchObject({ id: virtualModel.id, version_number: 0 });
  });

  it('hides which provider key served Metorial traffic', async () => {
    let tenant = await createTenant();
    let token = await createToken(tenant);

    await chat(token.secret, catalogModels.haiku);
    let [log] = await logsOf(tenant, 1);

    expect(log!.route).toEqual({
      provider: 'metorial',
      connection_owner: 'platform',
      connection_id: null,
      vendor_model_id: null
    });
    expect(log!.attempts).toMatchObject([
      {
        provider: 'metorial',
        connection_owner: 'platform',
        connection_id: null,
        vendor_model_id: null,
        outcome: 'succeeded'
      }
    ]);
  });

  it('names the customer connection that served a request', async () => {
    let tenant = await createTenant();
    let connection = await createConnection(tenant);
    let token = await createToken(tenant);

    await chat(token.secret, catalogModels.haiku);
    let [log] = await logsOf(tenant, 1);

    expect(log!.route).toEqual({
      provider: 'anthropic',
      connection_owner: 'customer',
      connection_id: connection.id,
      vendor_model_id: 'claude-haiku-5'
    });
  });

  it('records every attempt of a request that fell back', async () => {
    let tenant = await createTenant();
    await createConnection(tenant, { credentials: { apiKey: 'broken-key' } });
    let token = await createToken(tenant);
    respondPerKey(upstream, { 'broken-key': failing(503, 'overloaded') });

    await chat(token.secret, catalogModels.haiku);
    let [log] = await logsOf(tenant, 1);

    expect(log!.status).toBe('succeeded');
    expect(log!.attempts).toHaveLength(2);
    expect(log!.attempts[0]).toMatchObject({
      connection_owner: 'customer',
      outcome: 'failed'
    });
    expect(log!.attempts[0]!.error).toBeTruthy();
    expect(log!.attempts[1]).toMatchObject({
      connection_owner: 'platform',
      outcome: 'succeeded'
    });
  });

  it('records failed requests with their error', async () => {
    let tenant = await createTenant();
    let token = await createToken(tenant);
    upstream.respond(failing(400, 'bad input'));

    await chat(token.secret, catalogModels.haiku);
    let [log] = await logsOf(tenant, 1);

    expect(log).toMatchObject({
      status: 'failed',
      error: { code: 'upstream_invalid_request' }
    });
  });

  it('records requests the gateway rejected', async () => {
    let tenant = await createTenant();
    let token = await createLimitedToken(tenant, [
      { metric: 'requests', amount: 1, interval: '1d', mode: 'enforce' }
    ]);

    await chat(token.secret, catalogModels.haiku);
    await chat(token.secret, catalogModels.haiku);

    let rejected = await logsOf(tenant, 1, { statuses: ['rejected'] });
    expect(rejected[0]).toMatchObject({
      status: 'rejected',
      error: { code: 'rate_limit_exceeded' }
    });
    expect(await logsOf(tenant, 1, { statuses: ['succeeded'] })).toHaveLength(1);
  });

  it('records streamed requests with their usage', async () => {
    let tenant = await createTenant();
    let token = await createToken(tenant);
    upstream.respond({
      steps: [{ type: 'text', text: 'streamed' }],
      usage: { input: 9, output: 3 }
    });

    await drain(
      await openaiClient(token.secret).chat.completions.create({
        model: catalogModels.haiku,
        messages: [{ role: 'user', content: 'Hi' }],
        stream: true
      })
    );
    let [log] = await logsOf(tenant, 1);

    expect(log).toMatchObject({ status: 'succeeded', operation: expect.any(String) });
    expect(log!.usage).toMatchObject({ input: { total: 9 }, output: { total: 3 } });
  });

  it('prices requests from the offering', async () => {
    let tenant = await createTenant();
    let token = await createToken(tenant);

    await chat(token.secret, catalogModels.haiku);
    let [log] = await logsOf(tenant, 1);

    expect(log!.billed_cost!.total_usd).toBeCloseTo(1.41e-4, 9);
    expect(log!.cost).toMatchObject({ customer_usd: 0, decision_usd: 0 });
    expect(log!.cost.metorial_usd).toBeCloseTo(1.41e-4, 9);
  });

  it('prices customer traffic with the connection pricing override', async () => {
    let tenant = await createTenant();
    await createConnection(tenant, { pricingOverride: { multiplier: 2 } });
    let token = await createToken(tenant);

    await chat(token.secret, catalogModels.haiku);
    let [log] = await logsOf(tenant, 1);

    expect(log!.billed_cost!.total_usd).toBeCloseTo(2.82e-4, 9);
    expect(log!.cost.customer_usd).toBeCloseTo(2.82e-4, 9);
    expect(log!.cost.metorial_usd).toBe(0);
  });

  describe('listing', () => {
    it('filters by token, consumer, model and status', async () => {
      let tenant = await createTenant();
      let [alice, bob] = await Promise.all([
        createToken(tenant, { consumerRef: 'alice' }),
        createToken(tenant, { consumerRef: 'bob' })
      ]);

      await chat(alice.secret, catalogModels.haiku);
      await chat(alice.secret, catalogModels.sonnet);
      await chat(bob.secret, catalogModels.haiku);
      await logsOf(tenant, 3);

      expect(await logsOf(tenant, 2, { tokenIds: [alice.id] })).toHaveLength(2);
      expect(await logsOf(tenant, 1, { consumerRefs: ['bob'] })).toHaveLength(1);
      expect(await logsOf(tenant, 2, { modelSlugs: [catalogModels.haiku] })).toHaveLength(2);
      expect(await logsOf(tenant, 3, { sources: ['api'] })).toHaveLength(3);
      expect(await logsOf(tenant, 0, { statuses: ['failed'] })).toEqual([]);
    });

    it('finds a log by its request id', async () => {
      let tenant = await createTenant();
      let token = await createToken(tenant);
      let requestId = uniqueId('req');
      await chat(token.secret, catalogModels.haiku, {}, { 'x-request-id': uniqueId('req') });
      await chat(token.secret, catalogModels.haiku, {}, { 'x-request-id': requestId });
      let [newest] = await logsOf(tenant, 2);
      expect(newest!.request_id).toBe(requestId);

      let page = await gateway.inferenceLog.list({ ...tenant.scope, requestId });

      expect(page.items.map(log => log.id)).toEqual([newest!.id]);
    });

    it('pages newest first in both directions', async () => {
      let tenant = await createTenant();
      let token = await createToken(tenant);
      for (let request = 0; request < 3; request++)
        await chat(token.secret, catalogModels.haiku);
      let all = await logsOf(tenant, 3);

      let first = await gateway.inferenceLog.list({
        organizationId: tenant.organization.id,
        instanceId: tenant.instance.id,
        limit: 2
      });
      expect(first.items.map(log => log.id)).toEqual(all.slice(0, 2).map(log => log.id));
      expect(first.cursors.after).toBeTruthy();

      let second = await gateway.inferenceLog.list({
        organizationId: tenant.organization.id,
        instanceId: tenant.instance.id,
        limit: 2,
        after: first.cursors.after!
      });
      expect(second.items.map(log => log.id)).toEqual([all[2]!.id]);
      expect(second.cursors.after).toBeNull();
      expect(second.cursors.before).toBeTruthy();

      let back = await gateway.inferenceLog.list({
        organizationId: tenant.organization.id,
        instanceId: tenant.instance.id,
        limit: 2,
        before: second.cursors.before!
      });
      expect(back.items.map(log => log.id)).toEqual(all.slice(0, 2).map(log => log.id));
    });

    it('keeps logs inside their organization', async () => {
      let tenant = await createTenant();
      let token = await createToken(tenant);
      await chat(token.secret, catalogModels.haiku);
      let [log] = await logsOf(tenant, 1);
      let other = await gateway.organization.upsert({ ref: uniqueId('org') });

      await expectServiceError(
        gateway.inferenceLog.list({
          organizationId: other.id,
          instanceId: tenant.instance.id
        }),
        'not_found'
      );
      await expectServiceError(
        gateway.inferenceLog.get({ organizationId: other.id, inferenceLogId: log!.id }),
        'not_found'
      );
    });
  });

  describe('content', () => {
    it('is not stored unless the instance enables content logging', async () => {
      let tenant = await createTenant();
      let token = await createToken(tenant);
      await chat(token.secret, catalogModels.haiku);
      let [log] = await logsOf(tenant, 1);

      let fetched = await gateway.inferenceLog.get({
        organizationId: tenant.organization.id,
        inferenceLogId: log!.id,
        includeContent: true
      });

      expect(fetched.has_content).toBe(false);
      expect(fetched.content).toBeNull();
      expect(fetched.replay_body).toBeNull();
    });

    it('stores the prompt and response when content logging is on', async () => {
      let tenant = await createTenant({
        settings: { contentLogging: { retentionDays: 3 } },
        rules: { data: { contentLogging: { enabled: true } } }
      });
      let token = await createToken(tenant);
      upstream.respond({ steps: [{ type: 'text', text: 'The secret answer' }] });

      await chat(token.secret, catalogModels.haiku, {
        messages: [{ role: 'user', content: 'The secret question' }]
      });
      let [log] = await logsOf(tenant, 1);
      expect(log!.has_content).toBe(true);
      expect(log).not.toHaveProperty('content', expect.anything());

      let fetched = await gateway.inferenceLog.get({
        organizationId: tenant.organization.id,
        inferenceLogId: log!.id,
        includeContent: true
      });
      expect(JSON.stringify(fetched.content!.request)).toContain('The secret question');
      expect(JSON.stringify(fetched.content!.response)).toContain('The secret answer');
      expect(fetched.replay_body).toMatchObject({
        model: catalogModels.haiku,
        messages: [{ role: 'user', content: 'The secret question' }]
      });

      let withoutContent = await gateway.inferenceLog.get({
        organizationId: tenant.organization.id,
        inferenceLogId: log!.id
      });
      expect(withoutContent.content).toBeNull();
    });
  });

  describe('retention', () => {
    it('expires logs after the instance retention period', async () => {
      let tenant = await createTenant({ logRetentionDays: 2 });
      let token = await createToken(tenant);

      await chat(token.secret, catalogModels.haiku);
      let [log] = await logsOf(tenant, 1);

      let expiresInDays = (new Date(log!.expires_at).getTime() - Date.now()) / 86_400_000;
      expect(expiresInDays).toBeGreaterThan(1.9);
      expect(expiresInDays).toBeLessThan(2.1);
    });
  });

  describe('usage', () => {
    let range = () => ({
      from: new Date(Date.now() - 3_600_000),
      to: new Date(Date.now() + 3_600_000)
    });

    it('aggregates requests, tokens and cost over time', async () => {
      let tenant = await createTenant();
      let token = await createToken(tenant);
      upstream.respond({
        steps: [{ type: 'text', text: 'ok' }],
        usage: { input: 100, output: 20 }
      });
      for (let request = 0; request < 3; request++)
        await chat(token.secret, catalogModels.haiku);
      await logsOf(tenant, 3);

      let timeline = await gateway.inferenceLog.usageTimeline({
        ...tenant.scope,
        filter: range()
      });

      expect(timeline.object).toBe('ai_gateway#usage_timeline');
      let total = (key: 'requests' | 'succeeded' | 'inputTokens' | 'outputTokens') =>
        timeline.buckets.reduce((sum, bucket) => sum + bucket.total[key], 0);
      expect(total('requests')).toBe(3);
      expect(total('succeeded')).toBe(3);
      expect(total('inputTokens')).toBe(300);
      expect(total('outputTokens')).toBe(60);

      let busy = timeline.buckets.filter(bucket => bucket.total.requests > 0);
      expect(busy.length).toBeGreaterThan(0);
      for (let bucket of busy) {
        expect(bucket.latencyMs.avg).toBeGreaterThanOrEqual(0);
        expect(bucket.latencyMs.p50).toBeGreaterThanOrEqual(0);
      }
      expect(
        timeline.buckets.find(bucket => bucket.total.requests == 0)?.latencyMs ?? {
          avg: null,
          p50: null
        }
      ).toEqual({ avg: null, p50: null });
    });

    it('filters the timeline by token', async () => {
      let tenant = await createTenant();
      let [a, b] = await Promise.all([createToken(tenant), createToken(tenant)]);
      await chat(a.secret, catalogModels.haiku);
      await chat(b.secret, catalogModels.haiku);
      await chat(b.secret, catalogModels.haiku);
      await logsOf(tenant, 3);

      let timeline = await gateway.inferenceLog.usageTimeline({
        ...tenant.scope,
        filter: { ...range(), tokenIds: [b.id] }
      });

      expect(timeline.buckets.reduce((sum, bucket) => sum + bucket.total.requests, 0)).toBe(2);
    });

    it('splits the timeline into series per group', async () => {
      let tenant = await createTenant();
      let token = await createToken(tenant);
      await chat(token.secret, catalogModels.haiku);
      await chat(token.secret, catalogModels.sonnet);
      await chat(token.secret, catalogModels.sonnet);
      await logsOf(tenant, 3);

      let timeline = await gateway.inferenceLog.usageTimeline({
        ...tenant.scope,
        filter: range(),
        groupBy: 'model'
      });

      expect(timeline.keys.map(key => key.key)).toEqual([
        catalogModels.sonnet,
        catalogModels.haiku
      ]);
      let seriesTotal = (key: string) =>
        timeline.buckets.reduce((sum, bucket) => sum + (bucket.series[key]?.requests ?? 0), 0);
      expect(seriesTotal(catalogModels.sonnet)).toBe(2);
      expect(seriesTotal(catalogModels.haiku)).toBe(1);
    });

    it('breaks usage down by model with a total and the previous period', async () => {
      let tenant = await createTenant();
      let token = await createToken(tenant);
      await chat(token.secret, catalogModels.haiku);
      await chat(token.secret, catalogModels.sonnet);
      await chat(token.secret, catalogModels.sonnet);
      await logsOf(tenant, 3);

      let breakdown = await gateway.inferenceLog.usageBreakdown({
        ...tenant.scope,
        filter: range(),
        groupBy: 'model',
        orderBy: 'requests',
        compareToPrevious: true
      });

      expect(breakdown.object).toBe('ai_gateway#usage_breakdown');
      expect(breakdown.rows.map(row => [row.key, row.requests])).toEqual([
        [catalogModels.sonnet, 2],
        [catalogModels.haiku, 1]
      ]);
      expect(breakdown.other).toBeNull();
      expect(breakdown.total.requests).toBe(3);
      expect(breakdown.previousTotal!.requests).toBe(0);
    });

    it('keeps the remaining groups in other', async () => {
      let tenant = await createTenant();
      let token = await createToken(tenant);
      await chat(token.secret, catalogModels.haiku);
      await chat(token.secret, catalogModels.sonnet);
      await chat(token.secret, catalogModels.sonnet);
      await logsOf(tenant, 3);

      let breakdown = await gateway.inferenceLog.usageBreakdown({
        ...tenant.scope,
        filter: range(),
        groupBy: 'model',
        limit: 1
      });

      expect(breakdown.rows.map(row => row.key)).toEqual([catalogModels.sonnet]);
      expect(breakdown.other!.requests).toBe(1);
      expect(breakdown.total.requests).toBe(3);
    });

    it('rejects an empty range', async () => {
      let tenant = await createTenant();
      let now = new Date();

      await expect(
        gateway.inferenceLog.usageTimeline({ ...tenant.scope, filter: { from: now, to: now } })
      ).rejects.toThrow();
    });
  });
});
