import { forbiddenError, ServiceError } from '@lowerdeck/error';
import { declarePresenter } from '@metorial/presenter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Controller,
  Group,
  Handler,
  Path
} from '../../../../../../../../platform/packages/rest/src/controller';
import { createGatewayLogPaginator } from '../../../../../../../../products/agents/modules/ai-gateway/src/lib/paginator';
import { v1AiGatewayInferenceLogPresenter } from '../../../../../../../../platform/presenters/src/implementation/aiGateway/inferenceLog';
import { aiGatewayInferenceLogType } from '../../../../../../../../platform/presenters/src/types';

let mocks = vi.hoisted(() => ({
  get: vi.fn(),
  list: vi.fn(),
  fetchPage: vi.fn(),
  resolveRef: vi.fn(),
  findForRefs: vi.fn(),
  findForIds: vi.fn(),
  checkAccess: vi.fn(),
  checkTargetAccess: vi.fn(),
  getFlags: vi.fn()
}));

vi.mock('@metorial/rest', () => ({ Controller, Group, Handler, Path }));

vi.mock('@metorial/module-ai-gateway', () => ({
  aiGatewayConsumerService: { resolveRef: mocks.resolveRef, findForRefs: mocks.findForRefs },
  aiGatewayInferenceLogService: { get: mocks.get, list: mocks.list },
  aiGatewayTokenService: { findForIds: mocks.findForIds }
}));
vi.mock('@metorial/module-access', () => ({
  accessService: { checkAccess: mocks.checkAccess, checkTargetAccess: mocks.checkTargetAccess }
}));
vi.mock('@metorial/module-flags', () => ({
  flagService: { getFlags: mocks.getFlags },
  isFlagEnabled: (flag: unknown) => flag === true,
  getFlagDisabledReason: () => undefined
}));
vi.mock('../../../middleware/apiGroup', () => ({ apiGroup: Group.create() }));
vi.mock('../../../middleware/instanceGroup', () => ({
  instanceGroup: Group.create(),
  instancePath: (path: string, sdkPath: string) => [
    Path(`/${path}`, sdkPath),
    Path(`/instances/:instanceId/${path}`, `management.instance.${sdkPath}`),
    Path(`/dashboard/instances/:instanceId/${path}`, `dashboard.instance.${sdkPath}`)
  ]
}));
vi.mock('@metorial/presenters', () => ({
  aiGatewayInferenceLogPresenter: declarePresenter(aiGatewayInferenceLogType, {
    mt_2025_01_01_dashboard: v1AiGatewayInferenceLogPresenter,
    mt_2026_01_01_magnetar: v1AiGatewayInferenceLogPresenter
  })
}));

let { aiGatewayInferenceLogController } = await import('./inferenceLog');

let logHandler = (method: keyof typeof aiGatewayInferenceLogController.handlers) => {
  let handler = aiGatewayInferenceLogController.handlers[method];
  if (!(handler instanceof Handler)) throw new Error('Expected an inference log handler');

  return handler;
};

let instance = { oid: 7n, id: 'ins_1', project: { oid: 8n }, organization: { oid: 9n } };
let context = {
  instance,
  organization: instance.organization,
  project: instance.project,
  auditScope: { organizationOid: 9n }
};

let receivedAt = new Date('2026-11-20T10:00:00.000Z');
let completedAt = new Date('2026-11-20T10:00:01.200Z');

let consumerPreview = { id: 'icon_1', name: 'Ada Lovelace', email: 'ada@example.com' };
let consumerLookup = (refs: Record<string, unknown> = { icon_1: consumerPreview }) => ({
  get: (ref: string | null) => (ref ? (refs[ref] ?? null) : null)
});

let tokenPreview = { id: 'agtk_1', name: 'Production', prefix: 'mtag_abc' };
let tokenLookup = (ids: Record<string, unknown> = { agtk_1: tokenPreview }) => ({
  get: (id: string | null) => (id ? (ids[id] ?? null) : null)
});

let log = {
  object: 'ai_gateway#inference_log',
  organizationId: 'gwo_1',
  projectId: 'gwp_1',
  instanceId: 'gwi_1',
  consumerRef: 'icon_1',

  id: 'ilog_2',
  token_id: 'agtk_1',
  consumer_id: 'icon_1',
  source: 'playground',
  actor_id: 'mem_1',

  dialect: 'openai_chat',
  operation: 'stream',
  request_id: null,

  requested_model: 'support-router',
  model: { id: 'mdl_1', slug: 'anthropic/claude-sonnet-4', lab_slug: 'anthropic' },
  virtual_model: {
    id: 'vm_1',
    slug: 'support-router',
    version_id: 'vmv_1',
    version_number: 3,
    rule_id: 'rule_hard',
    reason: 'rule',
    trace: [{ rule_id: 'rule_hard', outcome: 'matched', error: null }],
    targets: ['anthropic/claude-sonnet-4'],
    skipped_targets: [],
    decision: null
  },
  metadata: { 'Customer-Tier': 'gold' },
  route: {
    provider: 'anthropic',
    connection_owner: 'customer',
    connection_id: 'pcon_1',
    vendor_model_id: 'claude-sonnet-4-20250514'
  },
  attempts: [
    {
      provider: 'metorial',
      connection_owner: 'platform',
      connection_id: null,
      vendor_model_id: null,
      started_at: receivedAt,
      duration_ms: 300,
      outcome: 'failed',
      error: {
        code: 'upstream_error',
        message: 'Overloaded',
        stage: 'upstream',
        param: null,
        http_status: 529,
        provider_code: null
      }
    },
    {
      provider: 'anthropic',
      connection_owner: 'customer',
      connection_id: 'pcon_1',
      vendor_model_id: 'claude-sonnet-4-20250514',
      started_at: receivedAt,
      duration_ms: 900,
      outcome: 'succeeded',
      error: null
    }
  ],

  status: 'succeeded',
  finish_reason: 'stop',
  error: null,

  usage: {
    input: { total: 120, no_cache: 100, cache_read: 20, cache_write: 0 },
    output: { total: 40, text: 30, reasoning: 10 }
  },
  cost: { total_usd: 0.000906, customer_usd: 0.000906, metorial_usd: 0, decision_usd: 0 },
  billed_cost: {
    currency: 'USD',
    priced: true,
    total_usd: 0.000906,
    components: {
      input: 0.0003,
      cache_read: 0.000006,
      cache_write: 0,
      output: 0.00045,
      reasoning: 0.00015
    },
    pricing_source: 'offering'
  },
  cache: null,
  guardrails: null,

  timing: {
    received_at: receivedAt,
    upstream_started_at: null,
    first_token_at: null,
    completed_at: completedAt,
    total_ms: 1200,
    upstream_ms: 900,
    time_to_first_token_ms: null
  },
  request: { message_count: 3, tool_count: 0, max_output_tokens: null, user_agent: null },

  has_content: true,
  content: null,
  replay_body: null,

  expires_at: new Date('2026-12-20T10:00:00.000Z'),
  created_at: receivedAt
};

let request = (input: { query?: Record<string, unknown> }) =>
  ({
    body: {},
    query: input.query ?? {},
    apiVersion: 'mt_2026_01_01_magnetar',
    auth: { type: 'machine' },
    params: { inferenceLogId: 'ilog_2' },
    sharedMiddlewareMemo: new Map()
  }) as any;

let presented = async (result: { response: any }) =>
  await result.response({ apiVersion: 'mt_2026_01_01_magnetar' }).run();

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getFlags.mockResolvedValue({ 'ai-gateway-enabled': true, 'paid-ai-gateway': true });
  mocks.resolveRef.mockResolvedValue('icon_1');
  mocks.findForRefs.mockResolvedValue(consumerLookup());
  mocks.findForIds.mockResolvedValue(tokenLookup());
  mocks.get.mockResolvedValue(log);
  mocks.fetchPage.mockResolvedValue({
    items: [log],
    cursors: { before: null, after: '1795600000000:ilog_2' }
  });
  mocks.list.mockImplementation(() => createGatewayLogPaginator(mocks.fetchPage));
});

describe('ai gateway inference logs', () => {
  it('presents a log in snake_case, keeping metadata keys and dropping internal ids', async () => {
    let result = await logHandler('get').run(request({}), context);
    let body = await presented(result);

    expect(body).toMatchObject({
      object: 'ai_gateway.inference_log',
      id: 'ilog_2',
      token_id: 'agtk_1',
      token: { object: 'ai_gateway.token#preview', ...tokenPreview },
      consumer: { object: 'consumer#preview', ...consumerPreview },
      source: 'playground',
      actor_id: 'mem_1',
      requested_model: 'support-router',
      model: { id: 'mdl_1', slug: 'anthropic/claude-sonnet-4', lab_slug: 'anthropic' },
      virtual_model: {
        version_number: 3,
        rule_id: 'rule_hard',
        trace: [{ rule_id: 'rule_hard', outcome: 'matched', error: null }],
        skipped_targets: []
      },
      metadata: { 'Customer-Tier': 'gold' },
      route: {
        provider: 'anthropic',
        connection_owner: 'customer',
        connection_id: 'pcon_1',
        vendor_model_id: 'claude-sonnet-4-20250514'
      },
      attempts: [
        {
          provider: 'metorial',
          connection_owner: 'platform',
          connection_id: null,
          vendor_model_id: null,
          duration_ms: 300,
          error: { code: 'upstream_error', stage: 'upstream', http_status: 529, param: null }
        },
        { connection_id: 'pcon_1', outcome: 'succeeded', error: null }
      ],
      usage: {
        input: { total: 120, no_cache: 100, cache_read: 20, cache_write: 0 },
        output: { total: 40, text: 30, reasoning: 10 }
      },
      cost: { total_usd: 0.000906, customer_usd: 0.000906, metorial_usd: 0, decision_usd: 0 },
      billed_cost: {
        total_usd: 0.000906,
        components: { cache_read: 0.000006 },
        pricing_source: 'offering'
      },
      timing: {
        received_at: receivedAt,
        total_ms: 1200,
        upstream_ms: 900,
        first_token_at: null,
        time_to_first_token_ms: null
      },
      request: { message_count: 3, tool_count: 0, max_output_tokens: null, user_agent: null },
      has_content: true,
      content: null,
      created_at: receivedAt
    });
    expect(body).not.toHaveProperty('organization_id');
    expect(body).not.toHaveProperty('instance_id');
    expect(body).not.toHaveProperty('project_id');
    expect(body).not.toHaveProperty('consumer_id');
    expect(mocks.checkAccess).toHaveBeenCalledWith(
      expect.objectContaining({ possibleScopes: ['instance.ai_gateway.inference_log:read'] })
    );
  });

  it('embeds the tokens of a whole page with one lookup', async () => {
    mocks.fetchPage.mockResolvedValue({
      items: [log, { ...log, id: 'ilog_1', token_id: 'agtk_gone' }],
      cursors: { before: null, after: null }
    });

    let result = await logHandler('list').run(request({}), context);
    let list = await presented(result);

    expect(mocks.findForIds).toHaveBeenCalledTimes(1);
    expect(mocks.findForIds).toHaveBeenCalledWith({ instance, ids: ['agtk_1', 'agtk_gone'] });
    expect(list.items.map((item: any) => item.token)).toEqual([
      { object: 'ai_gateway.token#preview', ...tokenPreview },
      null
    ]);
  });

  it('only loads content when include_content is set', async () => {
    await logHandler('get').run(request({}), context);

    expect(mocks.get).toHaveBeenLastCalledWith({
      instance,
      inferenceLogId: 'ilog_2',
      includeContent: false
    });

    mocks.get.mockResolvedValue({
      ...log,
      content: { request: { messages: [{ role: 'user', content: 'Hi' }] }, response: null },
      replay_body: { model: 'support-router', messages: [{ role: 'user', content: 'Hi' }] }
    });
    let result = await logHandler('get').run(
      request({ query: { include_content: 'true' } }),
      context
    );

    expect(mocks.get).toHaveBeenLastCalledWith({
      instance,
      inferenceLogId: 'ilog_2',
      includeContent: true
    });
    let body = await presented(result);
    expect(body.content).toEqual({
      request: { messages: [{ role: 'user', content: 'Hi' }] },
      response: null
    });
    expect(body.replay_body).toEqual({
      model: 'support-router',
      messages: [{ role: 'user', content: 'Hi' }]
    });
  });

  it('maps the list filters, repeated or single', async () => {
    await logHandler('list').run(
      request({
        query: {
          token_id: ['agtk_1', 'agtk_2'],
          consumer_id: 'con_1',
          model: 'anthropic/claude-sonnet-4',
          virtual_model_id: 'vm_1',
          rule_id: 'vm_1:hard',
          provider: 'metorial',
          provider_connection_id: ['pcon_1', 'metorial'],
          status: ['failed', 'rejected'],
          source: 'playground',
          cache_hit: 'true',
          guardrail_check: 'pii',
          from: '2026-11-01T00:00:00.000Z',
          request_id: 'req_1'
        }
      }),
      context
    );

    expect(mocks.list).toHaveBeenCalledWith({
      instance,
      filter: {
        tokenIds: ['agtk_1', 'agtk_2'],
        consumerIds: ['con_1'],
        modelSlugs: ['anthropic/claude-sonnet-4'],
        virtualModelIds: ['vm_1'],
        ruleIds: ['vm_1:hard'],
        providerSlugs: ['metorial'],
        connectionIds: ['pcon_1', 'metorial'],
        statuses: ['failed', 'rejected'],
        sources: ['playground'],
        cacheHit: true,
        guardrail: { check: 'pii', action: undefined },
        from: new Date('2026-11-01T00:00:00.000Z'),
        to: undefined
      },
      requestId: 'req_1'
    });
  });

  it('rejects an unknown status', async () => {
    await expect(
      logHandler('list').run(request({ query: { status: 'pending' } }), context)
    ).rejects.toMatchObject({ data: { status: 400 } });
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it('pages both ways with the gateway cursors', async () => {
    let first = await presented(await logHandler('list').run(request({}), context));

    expect(first.items[0].content).toBeNull();
    expect(first.pagination).toMatchObject({ has_more_after: true, has_more_before: false });
    expect(mocks.fetchPage).toHaveBeenLastCalledWith({ limit: 20 });

    await logHandler('list').run(
      request({ query: { after: first.pagination.after } }),
      context
    );
    expect(mocks.fetchPage).toHaveBeenLastCalledWith({
      limit: 20,
      after: '1795600000000:ilog_2'
    });

    await logHandler('list').run(
      request({ query: { before: '1795600000000:ilog_1' } }),
      context
    );
    expect(mocks.fetchPage).toHaveBeenLastCalledWith({
      limit: 20,
      before: '1795600000000:ilog_1'
    });
  });

  it('requires the AI gateway flag', async () => {
    mocks.getFlags.mockResolvedValue({ 'ai-gateway-enabled': false, 'paid-ai-gateway': true });

    await expect(logHandler('get').run(request({}), context)).rejects.toMatchObject({
      data: { status: 403 }
    });
    expect(mocks.get).not.toHaveBeenCalled();
  });

  it('rejects callers without inference log access', async () => {
    mocks.checkAccess.mockRejectedValue(new ServiceError(forbiddenError()));

    await expect(logHandler('list').run(request({}), context)).rejects.toMatchObject({
      data: { status: 403 }
    });
    expect(mocks.list).not.toHaveBeenCalled();
  });
});
