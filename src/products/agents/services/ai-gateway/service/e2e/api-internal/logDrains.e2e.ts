import { eventually, expectServiceError, uniqueId } from '@metorial/e2e';
import { db } from '@mtsrc/ai-gateway-db';
import { catalogModels } from '@mtsrc/ai-gateway-testing';
import { describe, expect, it } from 'vitest';
import { gateway } from '../support/client';
import {
  chat,
  createLimit,
  createToken,
  createTenant,
  useCatalog,
  useTenant,
  useUpstream,
  type Tenant
} from '../support/fixtures';

let serialize = (value: unknown) =>
  JSON.stringify(value, (_key, entry) => (typeof entry == 'bigint' ? String(entry) : entry));

let createWebhookDrain = (tenant: Tenant, input: Record<string, unknown> = {}) =>
  gateway.logDrain.create({
    ...tenant.scope,
    name: uniqueId('drain'),
    provider: 'webhook',
    config: { url: 'https://hooks.example.com/ai-gateway' },
    ...input
  });

let createDatadogDrain = (tenant: Tenant, apiKey = uniqueId('dd-key')) =>
  gateway.logDrain.create({
    ...tenant.scope,
    name: uniqueId('drain'),
    provider: 'datadog',
    config: { site: 'datadoghq.eu' },
    secret: { apiKey }
  });

let outboxFor = (tenant: Tenant, type: string) =>
  db.gatewayEventOutbox.findMany({
    where: { instance: { id: tenant.instance.id }, type },
    orderBy: { oid: 'asc' }
  });

describe('ai-gateway log drain api', () => {
  let tenant = useTenant();

  it('generates a webhook signing secret and reveals it only on creation', async () => {
    let drain = await createWebhookDrain(tenant, {
      filter: { modelSlugs: ['anthropic/claude-sonnet-4'], statuses: ['failed'] }
    });

    expect(drain).toMatchObject({
      object: 'ai_gateway#log_drain',
      provider: 'webhook',
      config: { url: 'https://hooks.example.com/ai-gateway' },
      filter: { modelSlugs: ['anthropic/claude-sonnet-4'], statuses: ['failed'] },
      includeContent: false,
      status: 'active',
      instance: { id: tenant.instance.id }
    });
    expect(drain.signingSecret).toMatch(/^metorial_aigw_whsec_/);
    expect(drain.secretHint).toBe(`…${drain.signingSecret!.slice(-4)}`);

    let fetched = await gateway.logDrain.get({ ...tenant.scope, logDrainId: drain.id });
    expect(fetched).not.toHaveProperty('signingSecret');

    let secret = await gateway.logDrain.getSecret({ logDrainId: drain.id });
    expect(secret.secret).toEqual({ signingSecret: drain.signingSecret });
  });

  it('rotates the signing secret', async () => {
    let drain = await createWebhookDrain(tenant);
    let rotated = await gateway.logDrain.rotateSecret({
      ...tenant.scope,
      logDrainId: drain.id
    });

    expect(rotated.signingSecret).not.toBe(drain.signingSecret);
    expect((await gateway.logDrain.getSecret({ logDrainId: drain.id })).secret).toEqual({
      signingSecret: rotated.signingSecret
    });
  });

  it('keeps provider secrets out of the database', async () => {
    let apiKey = 'dd-api-key-never-stored-in-postgres';
    let drain = await createDatadogDrain(tenant, apiKey);
    let row = await db.logDrain.findUniqueOrThrow({ where: { id: drain.id } });

    expect(drain.secretHint).toBe('…gres');
    expect(serialize(row)).not.toContain(apiKey);
    expect((await gateway.logDrain.getSecret({ logDrainId: drain.id })).secret).toEqual({
      apiKey
    });
  });

  it.each([
    {
      provider: 'otlp',
      config: { endpoint: 'https://otel.example.com', protocol: 'http/protobuf' },
      secret: { headers: { Authorization: 'Bearer otel-token' } },
      update: { config: { endpoint: 'https://otel2.example.com', protocol: 'http/json' } },
      stored: { headerNames: ['Authorization'], protocol: 'http/json' }
    },
    {
      provider: 'datadog',
      config: { site: 'datadoghq.com', tags: ['env:e2e'] },
      secret: { apiKey: 'dd-key-0001' },
      update: { secret: { apiKey: 'dd-key-0002' } },
      stored: { site: 'datadoghq.com' }
    },
    {
      provider: 'splunk',
      config: { url: 'https://splunk.example.com:8088', index: 'ai' },
      secret: { token: 'splunk-token-0001' },
      update: { config: { url: 'https://splunk.example.com:8088', index: 'gateway' } },
      stored: { index: 'gateway' }
    },
    {
      provider: 's3',
      config: { bucket: 'ai-gateway-logs', region: 'eu-central-1', prefix: 'e2e/' },
      secret: { roleArn: 'arn:aws:iam::123456789012:role/drain', externalId: 'ext-1' },
      update: { name: 'Renamed' },
      stored: { bucket: 'ai-gateway-logs' }
    }
  ] as const)('creates, updates and deletes a $provider drain', async testCase => {
    let own = await createTenant();
    let drain = await gateway.logDrain.create({
      ...own.scope,
      name: uniqueId('drain'),
      provider: testCase.provider,
      config: testCase.config,
      secret: testCase.secret
    });
    expect(drain).toMatchObject({ provider: testCase.provider, signingSecret: null });

    let updated = await gateway.logDrain.update({
      ...own.scope,
      logDrainId: drain.id,
      ...testCase.update
    });
    expect(updated.config).toMatchObject(testCase.stored);

    if ('secret' in testCase.update) {
      expect((await gateway.logDrain.getSecret({ logDrainId: drain.id })).secret).toEqual(
        testCase.update.secret
      );
    }

    await gateway.logDrain.delete({ ...own.scope, logDrainId: drain.id });
    await expectServiceError(
      gateway.logDrain.get({ ...own.scope, logDrainId: drain.id }),
      'not_found'
    );
  });

  it('rejects invalid configs and secrets', async () => {
    await expectServiceError(
      createWebhookDrain(tenant, { config: { url: 'not a url' } }),
      'bad_request'
    );
    await expectServiceError(
      createWebhookDrain(tenant, { secret: { signingSecret: 'mine' } }),
      'bad_request'
    );
    await expectServiceError(
      gateway.logDrain.create({
        ...tenant.scope,
        name: 'Datadog',
        provider: 'datadog',
        config: { site: 'datadoghq.eu' }
      }),
      'bad_request'
    );
  });

  it('allows at most five drains per instance', async () => {
    let own = await createTenant();
    for (let i = 0; i < 5; i++) await createWebhookDrain(own);

    await expectServiceError(createWebhookDrain(own), 'log_drain_limit_reached');

    let drains = await gateway.logDrain.list({ ...own.scope });
    await gateway.logDrain.delete({ ...own.scope, logDrainId: drains.items[0]!.id });
    await expect(createWebhookDrain(own)).resolves.toBeDefined();
  });

  it('lets users pause and resume, but never lets the drain service override a user pause', async () => {
    let drain = await createWebhookDrain(tenant);

    let paused = await gateway.logDrain.update({
      ...tenant.scope,
      logDrainId: drain.id,
      status: 'paused'
    });
    expect(paused.status).toBe('paused_by_user');

    await expectServiceError(
      gateway.logDrain.reportStatus({ logDrainId: drain.id, status: 'active' }),
      'log_drain_paused_by_user'
    );

    let resumed = await gateway.logDrain.update({
      ...tenant.scope,
      logDrainId: drain.id,
      status: 'active'
    });
    expect(resumed.status).toBe('active');
  });

  it('records one paused event when the drain service pauses a drain after errors', async () => {
    let own = await createTenant();
    let drain = await createWebhookDrain(own);

    for (let i = 0; i < 2; i++) {
      await gateway.logDrain.reportStatus({
        logDrainId: drain.id,
        status: 'paused_by_error',
        statusMessage: 'HTTP 500 from destination'
      });
    }

    let events = await outboxFor(own, 'ai_gateway.log_drain.paused');
    expect(events).toHaveLength(1);
    expect(events[0]!.payload).toEqual({
      logDrainId: drain.id,
      statusMessage: 'HTTP 500 from destination'
    });

    let fetched = await gateway.logDrain.get({ ...own.scope, logDrainId: drain.id });
    expect(fetched).toMatchObject({
      status: 'paused_by_error',
      statusMessage: 'HTTP 500 from destination'
    });
  });

  it('lists active drains and changes for the drain service', async () => {
    let own = await createTenant();
    let since = new Date(Date.now() - 1_000);
    let active = await createWebhookDrain(own);
    let paused = await createWebhookDrain(own);
    await gateway.logDrain.update({ ...own.scope, logDrainId: paused.id, status: 'paused' });
    let deleted = await createWebhookDrain(own);
    await gateway.logDrain.delete({ ...own.scope, logDrainId: deleted.id });

    let collect = async (
      list: (
        cursor?: string
      ) => Promise<{ items: { id: string }[]; nextCursor?: string | null }>
    ) => {
      let ids: string[] = [];
      let cursor: string | undefined;
      do {
        let page = await list(cursor);
        ids.push(...page.items.map(item => item.id));
        cursor = page.nextCursor ?? undefined;
      } while (cursor);
      return ids;
    };

    let activeIds = await collect(cursor =>
      gateway.logDrain.listActive({ cursor, limit: 500 })
    );
    expect(activeIds).toContain(active.id);
    expect(activeIds).not.toContain(paused.id);
    expect(activeIds).not.toContain(deleted.id);

    let changes = await gateway.logDrain.changesSince({ updatedAfter: since, limit: 500 });
    let changedIds = changes.items.map(item => item.id);
    expect(changedIds).toEqual(expect.arrayContaining([active.id, paused.id, deleted.id]));
    expect(changes.items.find(item => item.id == deleted.id)?.deletedAt).toBeTruthy();
  });

  it('does not report delivery progress as a change', async () => {
    let own = await createTenant();
    let drain = await createWebhookDrain(own);
    let after = new Date();

    await gateway.logDrain.reportStatus({
      logDrainId: drain.id,
      lastDeliveredAt: new Date(),
      lagSeconds: 3
    });

    let changes = await gateway.logDrain.changesSince({ updatedAfter: after, limit: 500 });
    expect(changes.items.map(item => item.id)).not.toContain(drain.id);

    let fetched = await gateway.logDrain.get({ ...own.scope, logDrainId: drain.id });
    expect(fetched.lagSeconds).toBe(3);
  });

  it('hides drains of other instances', async () => {
    let other = await createTenant();
    let drain = await createWebhookDrain(other);

    await expectServiceError(
      gateway.logDrain.get({ ...tenant.scope, logDrainId: drain.id }),
      'not_found'
    );
  });
});

describe('ai-gateway event outbox', () => {
  useCatalog();
  useUpstream();

  it('records a limit trip once per rule and window', async () => {
    let tenant = await createTenant();
    let token = await createToken(tenant);
    let limit = await createLimit(tenant, {
      owner: { scope: 'token', tokenId: token.id },
      metric: 'requests',
      amount: 1,
      interval: '1d',
      mode: 'enforce'
    });

    expect((await chat(token.secret, catalogModels.haiku)).status).toBe(200);
    expect((await chat(token.secret, catalogModels.haiku)).status).toBe(429);
    expect((await chat(token.secret, catalogModels.haiku)).status).toBe(429);

    await eventually(async () => {
      let events = await outboxFor(tenant, 'ai_gateway.limit.tripped');
      expect(events).toHaveLength(1);
      expect(events[0]!.payload).toMatchObject({
        scope: 'token',
        limitIds: [limit.id],
        metric: 'requests',
        amount: 1,
        gatewayTokenId: token.id
      });
    });
  });
});
