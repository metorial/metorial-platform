import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  gateway: {
    instance: { get: vi.fn(), upsert: vi.fn() },
    project: { get: vi.fn() },
    gatewayToken: {
      list: vi.fn(),
      get: vi.fn(),
      create: vi.fn(),
      createPlaygroundSession: vi.fn()
    },
    providerConnection: { setEnabled: vi.fn() },
    consumer: { upsert: vi.fn() },
    inferenceLog: { list: vi.fn(), get: vi.fn(), usageBreakdown: vi.fn() },
    limits: { usage: vi.fn() }
  },
  fire: vi.fn(),
  consumers: new Map<string, unknown>([['con_1', { id: 'con_1', name: 'Acme Corp' }]]),
  settings: { apiUrl: 'http://gateway.test', publicInferenceUrl: 'https://ai.test' } as {
    apiUrl: string;
    publicInferenceUrl?: string;
  }
}));

vi.mock('@metorial/db', () => ({
  addAfterTransactionHook: async (hook: () => unknown) => await hook(),
  db: { instance: { update: vi.fn() } }
}));

vi.mock('@metorial/fabric', () => ({ Fabric: { fire: mocks.fire } }));

vi.mock('../src/lib/client', () => ({ requireAiGateway: () => mocks.gateway }));

vi.mock('../src/env', () => ({ aiGatewaySettings: mocks.settings }));

vi.mock('@metorial/module-consumer-core', () => ({
  consumerService: {
    getConsumerById: async (d: { consumerId: string }) => {
      let consumer = mocks.consumers.get(d.consumerId);
      if (!consumer) throw new Error('consumer not found');
      return consumer;
    },
    findConsumersById: async (d: { consumerIds: string[] }) =>
      d.consumerIds.flatMap(id => (mocks.consumers.has(id) ? [mocks.consumers.get(id)] : []))
  }
}));

vi.mock('@metorial/module-organization', () => ({ notificationService: {} }));

vi.mock('@metorial/module-file', () => ({
  aiGatewayExportFilePurposeSlug: 'ai_gateway_export',
  fileLinkService: {},
  fileService: {},
  purposes: {}
}));

vi.mock('@metorial/module-event-delivery', () => ({
  assertDeliveryUrlAllowed: () => {},
  DeliveryUrlNotAllowedError: class extends Error {}
}));

vi.mock('@metorial/module-flags', () => ({
  flagService: { isFlagEnabledForScope: async () => true }
}));

import {
  aiGatewayConfigService,
  aiGatewayInferenceLogService,
  aiGatewayPlaygroundService,
  aiGatewayProviderConnectionService,
  aiGatewayTokenService,
  aiGatewayUsageService
} from '../src/services';

let auditScope = { type: 'test' } as any;
let instance = {
  oid: 3n,
  id: 'inst_1',
  name: 'Default',
  status: 'active',
  aiGatewayInstanceId: 'agin_1',
  organization: { oid: 1n, id: 'org_1', name: 'Acme', status: 'active' },
  project: { oid: 2n, id: 'proj_1', name: 'Production', status: 'active' }
} as any;

let scope = { organizationId: 'org_1', instanceId: 'inst_1' };

let token = (overrides: Record<string, unknown> = {}) => ({
  id: 'agtk_1',
  name: 'Backend',
  consumerRef: null,
  allowedModels: [],
  expiresAt: null,
  revokedAt: null,
  instance: { id: 'agin_1', ref: 'inst_1', projectId: 'agpr_1' },
  ...overrides
});

describe('ai gateway services', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.gateway.limits.usage.mockResolvedValue({
      instance: [],
      project: [],
      tokens: {},
      consumers: {}
    });
  });

  it('pages gateway lists through item-id cursors', async () => {
    mocks.gateway.gatewayToken.list.mockResolvedValue({
      items: [token({ id: 'agtk_1' }), token({ id: 'agtk_2' })],
      pagination: { has_more_after: true, has_more_before: false }
    });

    let first = await aiGatewayTokenService.list({ instance }).run({ limit: 2 });

    expect(mocks.gateway.gatewayToken.list).toHaveBeenCalledWith({
      ...scope,
      consumerRef: undefined,
      limit: 2,
      order: 'asc'
    });
    expect(first.pagination).toMatchObject({ hasNextPage: true, hasPreviousPage: false });

    await aiGatewayTokenService
      .list({ instance })
      .run({ limit: 2, after: first.pagination.after });

    expect(mocks.gateway.gatewayToken.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ after: 'agtk_2' })
    );
  });

  it('hides tokens that belong to another instance', async () => {
    mocks.gateway.gatewayToken.get.mockResolvedValue(
      token({ instance: { id: 'agin_2', ref: 'inst_2', projectId: 'agpr_1' } })
    );

    await expect(
      aiGatewayTokenService.get({ instance, gatewayTokenId: 'agtk_1' })
    ).rejects.toThrow();
  });

  it('creates tokens in the caller instance and records the action', async () => {
    mocks.gateway.gatewayToken.create.mockResolvedValue({ ...token(), secret: 'mtgw_secret' });

    await aiGatewayTokenService.create({
      instance,
      auditScope,
      input: { name: 'Backend', organizationId: 'org_x', instanceId: 'inst_x' } as any
    });

    expect(mocks.gateway.gatewayToken.create).toHaveBeenCalledWith({
      name: 'Backend',
      ...scope
    });
    expect(mocks.fire).toHaveBeenCalledWith('ai_gateway.token.created:after', {
      auditScope,
      instance,
      token: {
        id: 'agtk_1',
        name: 'Backend',
        consumerRef: null,
        allowedModels: [],
        expiresAt: null,
        revokedAt: null
      }
    });
  });

  it('mirrors the consumer of a token before creating it', async () => {
    mocks.consumers.set('con_2', {
      id: 'icon_2',
      name: 'Ada',
      email: 'ada@example.com',
      consumer: { id: 'con_2' }
    } as any);
    mocks.gateway.gatewayToken.create.mockResolvedValue({
      ...token({ consumerRef: 'icon_2' }),
      secret: 'mtgw_secret'
    });

    await aiGatewayTokenService.create({
      instance,
      auditScope,
      input: { name: 'Backend', consumerId: 'con_2' }
    });

    expect(mocks.gateway.consumer.upsert).toHaveBeenCalledWith({
      ...scope,
      ref: 'icon_2',
      parentRef: 'con_2',
      name: 'Ada',
      email: 'ada@example.com'
    });
    expect(mocks.gateway.gatewayToken.create).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Backend', consumerRef: 'icon_2' })
    );
    expect(mocks.gateway.consumer.upsert.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.gateway.gatewayToken.create.mock.invocationCallOrder[0]!
    );
  });

  it('records the previous state when a connection is disabled', async () => {
    let connection = {
      id: 'agpc_1',
      name: 'OpenAI',
      provider: { slug: 'openai' },
      status: 'valid',
      priority: 0
    } as any;
    mocks.gateway.providerConnection.setEnabled.mockResolvedValue({
      ...connection,
      status: 'disabled'
    });

    await aiGatewayProviderConnectionService.setEnabled({
      instance,
      connection,
      auditScope,
      enabled: false
    });

    expect(mocks.fire).toHaveBeenCalledWith(
      'ai_gateway.provider_connection.updated:after',
      expect.objectContaining({
        connection: expect.objectContaining({ status: 'disabled' }),
        previousConnection: expect.objectContaining({ status: 'valid' })
      })
    );
  });

  it('updates config through an instance upsert that keeps the core name', async () => {
    let gatewayInstance = { logRetentionDays: 30, settings: {}, limits: [] };
    mocks.gateway.instance.get.mockResolvedValue(gatewayInstance);
    mocks.gateway.instance.upsert.mockResolvedValue({
      ...gatewayInstance,
      logRetentionDays: 7
    });

    await aiGatewayConfigService.update({
      instance,
      auditScope,
      input: { logRetentionDays: 7 }
    });

    expect(mocks.gateway.instance.upsert).toHaveBeenCalledWith({
      organizationId: 'org_1',
      projectId: 'proj_1',
      ref: 'inst_1',
      name: 'Default',
      logRetentionDays: 7,
      settings: undefined,
      limits: undefined
    });
    expect(mocks.fire).toHaveBeenCalledWith(
      'ai_gateway.config.updated:after',
      expect.objectContaining({
        config: expect.objectContaining({ logRetentionDays: 7 }),
        previousConfig: expect.objectContaining({ logRetentionDays: 30 })
      })
    );
  });

  it('keeps given limit ids and generates the missing ones', async () => {
    mocks.gateway.instance.get.mockResolvedValue({ settings: {}, limits: [] });
    mocks.gateway.instance.upsert.mockResolvedValue({ settings: {}, limits: [] });

    await aiGatewayConfigService.update({
      instance,
      auditScope,
      input: {
        limits: [
          { id: 'budget', metric: 'spend_usd', amount: 50, interval: '1mo', mode: 'monitor' },
          { metric: 'requests', amount: 100, interval: '1m', mode: 'enforce' }
        ]
      }
    });

    let { limits } = mocks.gateway.instance.upsert.mock.calls[0]![0];
    expect(limits[0]).toMatchObject({ id: 'budget', mode: 'monitor' });
    expect(limits[1].id).toMatch(/^lim_[a-z0-9]{8}$/);
    expect(mocks.gateway.limits.usage).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: 'org_1', instanceId: 'inst_1' })
    );
  });

  it('pages inference logs both ways with the gateway cursors', async () => {
    mocks.gateway.inferenceLog.list.mockResolvedValue({
      items: [{ id: 'aglg_2' }],
      pagination: { hasMoreBefore: true, hasMoreAfter: true },
      cursors: { before: 'cur_newer', after: 'cur_older' }
    });

    let first = await aiGatewayInferenceLogService.list({ instance }).run({ limit: 1 });
    expect(first.pagination).toMatchObject({ hasNextPage: true, hasPreviousPage: true });

    await aiGatewayInferenceLogService
      .list({ instance })
      .run({ limit: 1, after: first.pagination.after });
    expect(mocks.gateway.inferenceLog.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ ...scope, limit: 1, after: 'cur_older' })
    );

    await aiGatewayInferenceLogService
      .list({ instance })
      .run({ limit: 1, before: first.pagination.before });
    expect(mocks.gateway.inferenceLog.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ ...scope, limit: 1, before: 'cur_newer' })
    );
  });

  it('translates consumer ids in log filters and passes the request id', async () => {
    mocks.gateway.inferenceLog.list.mockResolvedValue({
      items: [],
      pagination: { hasMoreBefore: false, hasMoreAfter: false },
      cursors: { before: null, after: null }
    });

    await aiGatewayInferenceLogService
      .list({
        instance,
        filter: { consumerIds: ['con_1'], statuses: ['failed'] },
        requestId: 'req_1'
      })
      .run({ limit: 10 });

    expect(mocks.gateway.inferenceLog.list).toHaveBeenCalledWith(
      expect.objectContaining({
        filter: { consumerRefs: ['con_1'], statuses: ['failed'] },
        requestId: 'req_1'
      })
    );
  });

  it('passes consumer labels of a usage breakdown through from the gateway', async () => {
    let row = (key: string | null, label: string | null) => ({ key, label, requests: 1 });
    mocks.gateway.inferenceLog.usageBreakdown.mockResolvedValue({
      groupBy: 'consumer',
      rows: [row('con_1', 'Acme Corp'), row(null, null)],
      other: null,
      total: row(null, null),
      previousTotal: null
    });

    let from = new Date('2026-11-01T00:00:00Z');
    let to = new Date('2026-11-08T00:00:00Z');
    let breakdown = await aiGatewayUsageService.breakdown({
      instance,
      input: { filter: { from, to }, groupBy: 'consumer' }
    });

    expect(mocks.gateway.inferenceLog.usageBreakdown).toHaveBeenCalledWith({
      ...scope,
      groupBy: 'consumer',
      filter: { from, to, consumerRefs: undefined }
    });
    expect(breakdown.rows.map(entry => entry.label)).toEqual(['Acme Corp', null]);
  });

  it('creates playground sessions for the acting member with the inference url', async () => {
    mocks.gateway.gatewayToken.createPlaygroundSession.mockResolvedValue({
      id: 'agtk_play',
      secret: 'mtgw_play'
    });

    let session = await aiGatewayPlaygroundService.createSession({
      instance,
      auditScope: { actor: { type: 'member', id: 'mem_1' } } as any,
      input: { metadata: { session: 'a' } }
    });

    expect(mocks.gateway.gatewayToken.createPlaygroundSession).toHaveBeenCalledWith({
      ...scope,
      metadata: { session: 'a' },
      actorRef: 'mem_1'
    });
    expect(session).toMatchObject({ secret: 'mtgw_play', inferenceUrl: 'https://ai.test' });
    expect(session.dialects.map(dialect => dialect.path)).toContain('/v1/chat/completions');
  });

  it('refuses playground sessions without a public inference url', async () => {
    mocks.settings.publicInferenceUrl = undefined;

    await expect(
      aiGatewayPlaygroundService.createSession({
        instance,
        auditScope: { actor: { type: 'member', id: 'mem_1' } } as any,
        input: {}
      })
    ).rejects.toThrow(/public inference URL/);
    expect(mocks.gateway.gatewayToken.createPlaygroundSession).not.toHaveBeenCalled();

    mocks.settings.publicInferenceUrl = 'https://ai.test';
  });

  it('hides inference logs recorded for another gateway instance', async () => {
    mocks.gateway.inferenceLog.get.mockResolvedValue({ id: 'aglg_1', instanceId: 'agin_2' });

    await expect(
      aiGatewayInferenceLogService.get({ instance, inferenceLogId: 'aglg_1' })
    ).rejects.toThrow();
  });
});
