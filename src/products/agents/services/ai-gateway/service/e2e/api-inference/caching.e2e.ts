import { eventually, expectServiceError } from '@metorial/e2e';
import { catalogModels } from '@mtsrc/ai-gateway-testing';
import { describe, expect, it } from 'vitest';
import { gateway, inferenceRest } from '../support/client';
import {
  chat,
  createTenant,
  createToken,
  useCatalog,
  useUpstream,
  type Tenant
} from '../support/fixtures';

let cachingOn = (caching: { ttlSeconds?: number; scope?: 'token' | 'instance' } = {}) => ({
  settings: { caching: { enabled: true, ...caching } }
});

let contentOf = (response: { body: any }) => response.body?.choices?.[0]?.message?.content;

let streamedContentOf = (text: string) =>
  text
    .split('\n')
    .filter(line => line.startsWith('data: {'))
    .map(line => JSON.parse(line.slice('data: '.length)).choices?.[0]?.delta?.content ?? '')
    .join('');

describe('ai-gateway response caching', () => {
  useCatalog();
  let upstream = useUpstream();

  let logsOf = async (tenant: Tenant): Promise<any[]> =>
    (
      await gateway.inferenceLog.list({
        organizationId: tenant.organization.id,
        instanceId: tenant.instance.id
      })
    ).items;

  // The entry is written after the response is sent, so the next request may still miss.
  let chatUntilHit = async (
    secret: string,
    extra: Record<string, unknown> = {},
    headers: Record<string, string> = {}
  ) => {
    let response: Awaited<ReturnType<typeof chat>> | undefined;
    await eventually(async () => {
      response = await chat(secret, catalogModels.haiku, extra, headers);
      expect(response.headers.get('x-metorial-cache')).toBe('hit');
    });
    return response!;
  };

  it('serves a repeated request from the cache without calling the provider', async () => {
    let tenant = await createTenant(cachingOn());
    let token = await createToken(tenant);
    upstream.respond({ steps: [{ type: 'text', text: 'Cached answer' }] });

    let first = await chat(token.secret, catalogModels.haiku);
    expect(first.status).toBe(200);
    expect(first.headers.get('x-metorial-cache')).toBe('miss');
    expect(contentOf(first)).toBe('Cached answer');

    await chatUntilHit(token.secret);
    let upstreamCalls = upstream.requests.length;

    let hit = await chat(token.secret, catalogModels.haiku);
    expect(hit.headers.get('x-metorial-cache')).toBe('hit');
    expect(contentOf(hit)).toBe('Cached answer');
    expect(Number(hit.headers.get('x-metorial-cache-age'))).toBeGreaterThanOrEqual(0);
    expect(hit.headers.get('x-metorial-provider')).toBeNull();

    let streamed = await inferenceRest(token.secret).post('/v1/chat/completions', {
      body: {
        model: catalogModels.haiku,
        messages: [{ role: 'user', content: 'Hi' }],
        stream: true
      }
    });
    expect(streamed.headers.get('x-metorial-cache')).toBe('hit');
    expect(streamedContentOf(streamed.text)).toBe('Cached answer');
    expect(streamed.text).toContain('[DONE]');
    expect(upstream.requests).toHaveLength(upstreamCalls);
  });

  it('logs hits with the source request, no provider usage and no cost', async () => {
    let tenant = await createTenant(cachingOn());
    let token = await createToken(tenant);
    upstream.respond({
      steps: [{ type: 'text', text: 'Logged' }],
      usage: { input: 30, output: 10 }
    });

    await chat(token.secret, catalogModels.haiku);
    await chatUntilHit(token.secret);

    let hit: any;
    let source: any;
    await eventually(async () => {
      let logs = await logsOf(tenant);
      hit = logs.find(log => log.cache);
      source = logs.find(log => log.id == hit?.cache.source_log_id);
      expect(source).toBeDefined();
    });

    expect(hit.cache).toMatchObject({ hit: true, source_log_id: source.id });
    expect(source.cache).toBeNull();
    expect(hit.cache.age_ms).toBeGreaterThanOrEqual(0);
    expect(hit.status).toBe('succeeded');
    expect(hit.cache.served_usage).toEqual(source.usage);
    expect(hit.usage.input.total).toBe(0);
    expect(hit.usage.output.total).toBe(0);
    expect(hit.attempts).toEqual([]);
  });

  it('honours skip and refresh', async () => {
    let tenant = await createTenant(cachingOn());
    let token = await createToken(tenant);
    upstream.respond({ steps: [{ type: 'text', text: 'First' }] });

    await chat(token.secret, catalogModels.haiku);
    await chatUntilHit(token.secret);
    let upstreamCalls = upstream.requests.length;

    let skipped = await chat(
      token.secret,
      catalogModels.haiku,
      {},
      { 'x-metorial-cache': 'skip' }
    );
    expect(skipped.headers.get('x-metorial-cache')).toBe('bypass');
    expect(upstream.requests).toHaveLength(upstreamCalls + 1);

    upstream.respond({ steps: [{ type: 'text', text: 'Second' }] });
    let refreshed = await chat(
      token.secret,
      catalogModels.haiku,
      {},
      { 'x-metorial-cache': 'refresh' }
    );
    expect(refreshed.headers.get('x-metorial-cache')).toBe('miss');
    expect(contentOf(refreshed)).toBe('Second');

    await eventually(async () => {
      let response = await chat(token.secret, catalogModels.haiku);
      expect(contentOf(response)).toBe('Second');
      expect(response.headers.get('x-metorial-cache')).toBe('hit');
    });
  });

  it('rejects invalid cache headers', async () => {
    let tenant = await createTenant(cachingOn());
    let token = await createToken(tenant);

    let response = await chat(
      token.secret,
      catalogModels.haiku,
      {},
      { 'x-metorial-cache': 'always' }
    );
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ error: { code: 'invalid_cache_header' } });
  });

  it('stops serving an entry once its ttl has passed', async () => {
    let tenant = await createTenant(cachingOn());
    let token = await createToken(tenant);
    let ttl = { 'x-metorial-cache-ttl': '1' };

    await chat(token.secret, catalogModels.haiku, {}, ttl);
    await chatUntilHit(token.secret, {}, ttl);

    await new Promise(resolve => setTimeout(resolve, 1_500));

    let expired = await chat(token.secret, catalogModels.haiku, {}, ttl);
    expect(expired.headers.get('x-metorial-cache')).toBe('miss');
    await chatUntilHit(token.secret, {}, ttl);
  });

  it('keeps tokens apart unless the cache is shared across the instance', async () => {
    let separate = await createTenant(cachingOn());
    let [a, b] = await Promise.all([createToken(separate), createToken(separate)]);
    await chat(a.secret, catalogModels.haiku);
    await chatUntilHit(a.secret);
    expect((await chat(b.secret, catalogModels.haiku)).headers.get('x-metorial-cache')).toBe(
      'miss'
    );

    let shared = await createTenant(cachingOn({ scope: 'instance' }));
    let [c, d] = await Promise.all([createToken(shared), createToken(shared)]);
    await chat(c.secret, catalogModels.haiku);
    await chatUntilHit(c.secret);
    expect((await chat(d.secret, catalogModels.haiku)).headers.get('x-metorial-cache')).toBe(
      'hit'
    );
  });

  it('does not serve a hit to a token that may not use the model', async () => {
    let tenant = await createTenant(cachingOn({ scope: 'instance' }));
    let open = await createToken(tenant);
    let restricted = await createToken(tenant, { allowedModels: [catalogModels.sonnet] });

    await chat(open.secret, catalogModels.haiku);
    await chatUntilHit(open.secret);

    let denied = await chat(restricted.secret, catalogModels.haiku);
    expect(denied.status).toBe(403);
  });

  it('purges stored responses for the instance or a single token', async () => {
    let tenant = await createTenant(cachingOn());
    let [a, b] = await Promise.all([createToken(tenant), createToken(tenant)]);

    for (let token of [a, b]) {
      await chat(token.secret, catalogModels.haiku);
      await chatUntilHit(token.secret);
    }

    let single = await gateway.responseCache.purge({ ...tenant.scope, tokenId: a.id });
    expect(single.purged).toBe(1);
    expect((await chat(a.secret, catalogModels.haiku)).headers.get('x-metorial-cache')).toBe(
      'miss'
    );
    expect((await chat(b.secret, catalogModels.haiku)).headers.get('x-metorial-cache')).toBe(
      'hit'
    );

    let all = await gateway.responseCache.purge(tenant.scope);
    expect(all.purged).toBeGreaterThanOrEqual(1);
    expect((await chat(b.secret, catalogModels.haiku)).headers.get('x-metorial-cache')).toBe(
      'miss'
    );

    await expectServiceError(
      gateway.responseCache.purge({ ...tenant.scope, tokenId: 'agtk_missing' }),
      'not_found'
    );
  });

  it('is off by default and cannot be combined with zero data retention', async () => {
    let tenant = await createTenant();
    let token = await createToken(tenant);
    let response = await chat(token.secret, catalogModels.haiku);
    expect(response.headers.get('x-metorial-cache')).toBeNull();

    await expectServiceError(
      gateway.instance.upsert({
        organizationId: tenant.organization.id,
        projectId: tenant.project.id,
        ref: tenant.instance.ref,
        settings: { zeroDataRetention: { required: true }, caching: { enabled: true } }
      }),
      'bad_request'
    );

    let cached = await createTenant(cachingOn());
    let updated = await gateway.instance.upsert({
      organizationId: cached.organization.id,
      projectId: cached.project.id,
      ref: cached.instance.ref,
      settings: { zeroDataRetention: { required: true } }
    });
    expect(updated.settings.caching.enabled).toBe(false);
  });
});
