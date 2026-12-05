import { forbiddenError, ServiceError } from '@lowerdeck/error';
import { declarePresenter } from '@metorial/presenter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Controller,
  Group,
  Handler,
  Path
} from '../../../../../../../../platform/packages/rest/src/controller';
import {
  v1AiGatewayUsageBreakdownPresenter,
  v1AiGatewayUsageTimelinePresenter
} from '../../../../../../../../platform/presenters/src/implementation/aiGateway/usage';
import {
  aiGatewayUsageBreakdownType,
  aiGatewayUsageTimelineType
} from '../../../../../../../../platform/presenters/src/types';

let mocks = vi.hoisted(() => ({
  timeline: vi.fn(),
  breakdown: vi.fn(),
  checkAccess: vi.fn(),
  checkTargetAccess: vi.fn(),
  getFlags: vi.fn()
}));

vi.mock('@metorial/rest', () => ({ Controller, Group, Handler, Path }));

vi.mock('@metorial/module-ai-gateway', () => ({
  aiGatewayUsageService: { timeline: mocks.timeline, breakdown: mocks.breakdown }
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
  aiGatewayUsageTimelinePresenter: declarePresenter(aiGatewayUsageTimelineType, {
    mt_2025_01_01_dashboard: v1AiGatewayUsageTimelinePresenter,
    mt_2026_01_01_magnetar: v1AiGatewayUsageTimelinePresenter
  }),
  aiGatewayUsageBreakdownPresenter: declarePresenter(aiGatewayUsageBreakdownType, {
    mt_2025_01_01_dashboard: v1AiGatewayUsageBreakdownPresenter,
    mt_2026_01_01_magnetar: v1AiGatewayUsageBreakdownPresenter
  })
}));

let { aiGatewayUsageController } = await import('./usage');

let usageHandler = (method: keyof typeof aiGatewayUsageController.handlers) => {
  let handler = aiGatewayUsageController.handlers[method];
  if (!(handler instanceof Handler)) throw new Error('Expected a usage handler');

  return handler;
};

let timelineHandler = () => usageHandler('timeline');

let instance = { oid: 7n, id: 'ins_1', project: { oid: 8n }, organization: { oid: 9n } };
let context = {
  instance,
  organization: instance.organization,
  project: instance.project,
  auditScope: { organizationOid: 9n }
};

let from = new Date('2026-11-20T00:00:00.000Z');
let to = new Date('2026-11-20T02:00:00.000Z');

let lite = (overrides: Record<string, number> = {}) => ({
  requests: 0,
  succeeded: 0,
  failed: 0,
  rejected: 0,
  cancelled: 0,
  inputTokens: 0,
  outputTokens: 0,
  costUsd: 0,
  metorialCostUsd: 0,
  ...overrides
});

let row = (
  key: string | null,
  label: string | null,
  overrides: Record<string, number> = {}
) => ({
  key,
  label,
  ...lite(overrides),
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  reasoningTokens: 0,
  customerCostUsd: 0,
  decisionCostUsd: 0,
  cacheHits: 0,
  savedUsd: 0,
  guardrailBlocked: 0,
  guardrailFlagged: 0,
  latencyMs: { p50: 400, p95: 900, avg: 450 },
  ttftMs: { p50: null, avg: null }
});

let usage = {
  object: 'ai_gateway#usage_timeline',
  interval: '1h',
  from,
  to,
  groupBy: 'model',
  keys: [
    { key: 'anthropic/claude-sonnet-4', label: 'Claude Sonnet 4' },
    { key: 'other', label: null }
  ],
  buckets: [
    {
      start: from,
      total: lite({ requests: 4, succeeded: 2, failed: 1, rejected: 1, costUsd: 0.012 }),
      series: {
        'anthropic/claude-sonnet-4': lite({ requests: 3, succeeded: 2, costUsd: 0.01 }),
        other: lite({ requests: 1, rejected: 1, costUsd: 0.002 })
      },
      latencyMs: { avg: 900, p50: 840 },
      ttftMs: { avg: 310 }
    },
    {
      start: new Date('2026-11-20T01:00:00.000Z'),
      total: lite(),
      series: {},
      latencyMs: { avg: null, p50: null },
      ttftMs: { avg: null }
    }
  ]
};

let breakdown = {
  object: 'ai_gateway#usage_breakdown',
  from,
  to,
  groupBy: 'provider_connection',
  rows: [row('metorial', 'Metorial', { requests: 3, costUsd: 0.01 })],
  other: row('other', null, { requests: 1 }),
  total: row(null, null, { requests: 4, costUsd: 0.012 }),
  previousTotal: row(null, null, { requests: 2 })
};

let request = (query: Record<string, unknown>) =>
  ({
    body: {},
    query,
    apiVersion: 'mt_2026_01_01_magnetar',
    auth: { type: 'machine' },
    params: {},
    sharedMiddlewareMemo: new Map()
  }) as any;

let presented = async (result: { response: any }) =>
  await result.response({ apiVersion: 'mt_2026_01_01_magnetar' }).run();

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getFlags.mockResolvedValue({ 'ai-gateway-enabled': true, 'paid-ai-gateway': true });
  mocks.timeline.mockResolvedValue(usage);
  mocks.breakdown.mockResolvedValue(breakdown);
});

describe('ai gateway usage timeline', () => {
  it('maps the query and presents the series in snake_case', async () => {
    let result = await timelineHandler().run(
      request({
        from: from.toISOString(),
        to: to.toISOString(),
        interval: '1h',
        group_by: 'model',
        token_id: 'agtk_1',
        consumer_id: ['con_1', 'con_2'],
        source: 'api'
      }),
      context
    );

    expect(mocks.timeline).toHaveBeenCalledWith({
      instance,
      input: {
        filter: expect.objectContaining({
          from,
          to,
          tokenIds: ['agtk_1'],
          consumerIds: ['con_1', 'con_2'],
          sources: ['api'],
          modelSlugs: undefined
        }),
        interval: '1h',
        groupBy: 'model'
      }
    });

    let body = await presented(result);
    expect(body).toMatchObject({
      object: 'ai_gateway.usage_timeline',
      interval: '1h',
      group_by: 'model',
      keys: [
        { key: 'anthropic/claude-sonnet-4', label: 'Claude Sonnet 4' },
        { key: 'other', label: null }
      ]
    });
    expect(body.buckets[0]).toEqual({
      start: from,
      total: {
        requests: 4,
        succeeded: 2,
        failed: 1,
        rejected: 1,
        cancelled: 0,
        input_tokens: 0,
        output_tokens: 0,
        cost_usd: 0.012,
        metorial_cost_usd: 0
      },
      series: {
        'anthropic/claude-sonnet-4': expect.objectContaining({ requests: 3, cost_usd: 0.01 }),
        other: expect.objectContaining({ requests: 1, rejected: 1 })
      },
      latency_ms: { avg: 900, p50: 840 },
      time_to_first_token_ms: { avg: 310 }
    });
    expect(body.buckets[1]).toMatchObject({
      total: { requests: 0 },
      series: {},
      latency_ms: { avg: null, p50: null },
      time_to_first_token_ms: { avg: null }
    });
    expect(mocks.checkAccess).toHaveBeenCalledWith(
      expect.objectContaining({ possibleScopes: ['instance.ai_gateway:read'] })
    );
  });

  it('rejects grouping a timeline by status', async () => {
    await expect(
      timelineHandler().run(
        request({ from: from.toISOString(), to: to.toISOString(), group_by: 'status' }),
        context
      )
    ).rejects.toMatchObject({ data: { status: 400 } });
  });

  it.each([
    [{ from: from.toISOString(), to: to.toISOString(), interval: '1m' }],
    [{ to: to.toISOString() }]
  ])('rejects an invalid query: %o', async query => {
    await expect(timelineHandler().run(request(query), context)).rejects.toMatchObject({
      data: { status: 400 }
    });
    expect(mocks.timeline).not.toHaveBeenCalled();
  });

  it('requires the paid AI gateway flag', async () => {
    mocks.getFlags.mockResolvedValue({ 'ai-gateway-enabled': true, 'paid-ai-gateway': false });

    await expect(
      timelineHandler().run(
        request({ from: from.toISOString(), to: to.toISOString() }),
        context
      )
    ).rejects.toMatchObject({ data: { status: 402 } });
    expect(mocks.timeline).not.toHaveBeenCalled();
  });

  it('rejects callers without read access', async () => {
    mocks.checkAccess.mockRejectedValue(new ServiceError(forbiddenError()));

    await expect(
      timelineHandler().run(
        request({ from: from.toISOString(), to: to.toISOString() }),
        context
      )
    ).rejects.toMatchObject({ data: { status: 403 } });
    expect(mocks.timeline).not.toHaveBeenCalled();
  });
});

describe('ai gateway usage breakdown', () => {
  it('maps the query and presents rows, other and totals', async () => {
    let result = await usageHandler('breakdown').run(
      request({
        from: from.toISOString(),
        to: to.toISOString(),
        group_by: 'provider_connection',
        order_by: 'requests',
        limit: '5',
        compare_to_previous: 'true',
        status: 'failed'
      }),
      context
    );

    expect(mocks.breakdown).toHaveBeenCalledWith({
      instance,
      input: {
        filter: expect.objectContaining({ from, to, statuses: ['failed'] }),
        groupBy: 'provider_connection',
        orderBy: 'requests',
        limit: 5,
        compareToPrevious: true
      }
    });

    let body = await presented(result);
    expect(body).toMatchObject({
      object: 'ai_gateway.usage_breakdown',
      group_by: 'provider_connection',
      rows: [
        {
          key: 'metorial',
          label: 'Metorial',
          requests: 3,
          cost_usd: 0.01,
          latency_ms: { p50: 400, p95: 900, avg: 450 },
          time_to_first_token_ms: { p50: null, avg: null }
        }
      ],
      other: { requests: 1 },
      total: { requests: 4, cost_usd: 0.012 },
      previous_total: { requests: 2 }
    });
    expect(body.other).not.toHaveProperty('key');
  });

  it.each([[{ group_by: 'region' }], [{ limit: '101' }], [{ order_by: 'latency' }]])(
    'rejects an invalid query: %o',
    async query => {
      await expect(
        usageHandler('breakdown').run(
          request({ from: from.toISOString(), to: to.toISOString(), ...query }),
          context
        )
      ).rejects.toMatchObject({ data: { status: 400 } });
      expect(mocks.breakdown).not.toHaveBeenCalled();
    }
  );
});
