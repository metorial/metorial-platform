import { forbiddenError, ServiceError } from '@lowerdeck/error';
import { declarePresenter } from '@metorial/presenter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Controller,
  Group,
  Handler,
  Path
} from '../../../../../../../../platform/packages/rest/src/controller';
import { v1AiGatewayExportPresenter } from '../../../../../../../../platform/presenters/src/implementation/aiGateway/export';
import { aiGatewayExportType } from '../../../../../../../../platform/presenters/src/types';

let mocks = vi.hoisted(() => ({
  create: vi.fn(),
  list: vi.fn(),
  get: vi.fn(),
  checkAccess: vi.fn(),
  checkTargetAccess: vi.fn(),
  getFlags: vi.fn()
}));

vi.mock('@metorial/rest', () => ({ Controller, Group, Handler, Path }));
vi.mock(
  '../../../../../../../../platform/presenters/src/implementation/files/file',
  async () => {
    let { v } = await import('@lowerdeck/validation');
    let { Presenter } = await import('@metorial/presenter');
    let { fileType } = await import('../../../../../../../../platform/presenters/src/types');

    return {
      v1FilePresenter: Presenter.create(fileType)
        .presenter(async ({ file }) => ({ object: 'file', id: file.id }))
        .schema(v.object({ object: v.literal('file'), id: v.string() }))
        .build()
    };
  }
);

vi.mock('@metorial/module-ai-gateway', async () => ({
  ...(await import('../../../../../../../../products/agents/modules/ai-gateway/src/lib/exportRef')),
  aiGatewayExportService: { create: mocks.create, list: mocks.list, get: mocks.get }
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
  aiGatewayExportPresenter: declarePresenter(aiGatewayExportType, {
    mt_2025_01_01_dashboard: v1AiGatewayExportPresenter,
    mt_2026_01_01_magnetar: v1AiGatewayExportPresenter
  })
}));

let { aiGatewayExportController } = await import('./export');

let handler = (name: 'create' | 'list' | 'get') => {
  let handler = aiGatewayExportController.handlers[name];
  if (!(handler instanceof Handler)) throw new Error(`Expected the ${name} handler`);

  return handler;
};

let instance = { oid: 7n, id: 'ins_1', project: { oid: 8n }, organization: { oid: 9n } };
let auditScope = { organizationOid: 9n, actor: { type: 'member', id: 'mem_1' } };
let context = {
  instance,
  organization: instance.organization,
  project: instance.project,
  auditScope
};

let from = new Date('2026-11-16T12:00:00.000Z');
let to = new Date('2026-11-23T12:00:00.000Z');
let expiresAt = new Date('2026-11-30T12:00:00.000Z');

let file = { id: 'fil_1' };

let aiGatewayExport = {
  export: {
    id: 'agex_1',
    status: 'completed',
    kind: 'usage',
    format: 'csv',
    from,
    to,
    filter: { modelSlugs: ['openai/gpt-5'], consumerRefs: ['con_1'] },
    groupBy: 'model',
    interval: '1d',
    includeContent: false,
    rows: 3,
    bytes: 120,
    parts: 1,
    truncated: false,
    error: null,
    fileRef: 'fil_1',
    createdBy: { type: 'member', id: 'mem_1' },
    completedAt: to,
    expiresAt,
    createdAt: to
  },
  file
};

let request = (d: {
  body?: Record<string, unknown>;
  query?: Record<string, unknown>;
  params?: Record<string, string>;
}) =>
  ({
    body: d.body ?? {},
    query: d.query ?? {},
    apiVersion: 'mt_2026_01_01_magnetar',
    auth: { type: 'machine' },
    params: d.params ?? {},
    sharedMiddlewareMemo: new Map()
  }) as any;

let presented = async (result: { response: any }) =>
  await result.response({ apiVersion: 'mt_2026_01_01_magnetar' }).run();

let presentedExport = {
  object: 'ai_gateway.export',
  id: 'agex_1',
  status: 'completed',
  kind: 'usage',
  format: 'csv',
  from,
  to,
  filter: {
    token_id: [],
    consumer_id: ['con_1'],
    model: ['openai/gpt-5'],
    virtual_model_id: [],
    rule_id: [],
    provider: [],
    provider_connection_id: [],
    status: [],
    source: []
  },
  group_by: 'model',
  interval: '1d',
  include_content: false,
  rows: 3,
  bytes: 120,
  truncated: false,
  error: null,
  file: { object: 'file', id: 'fil_1' },
  created_by: { type: 'member', id: 'mem_1' },
  created_at: to,
  completed_at: to,
  expires_at: expiresAt
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getFlags.mockResolvedValue({
    'ai-gateway-enabled': true,
    'paid-ai-gateway': true,
    'ai-gateway-exports': true
  });
  mocks.create.mockResolvedValue(aiGatewayExport);
  mocks.get.mockResolvedValue(aiGatewayExport);
  mocks.list.mockReturnValue({
    run: vi.fn().mockResolvedValue({
      items: [aiGatewayExport],
      pagination: { hasNextPage: false, hasPreviousPage: false }
    })
  });
});

describe('ai gateway exports', () => {
  it('maps the body to the service and presents the export with its file', async () => {
    let result = await handler('create').run(
      request({
        body: {
          kind: 'usage',
          format: 'csv',
          from: from.toISOString(),
          model: ['openai/gpt-5'],
          consumer_id: ['con_1'],
          status: ['failed'],
          group_by: 'model',
          interval: '1d'
        }
      }),
      context
    );

    expect(mocks.create).toHaveBeenCalledWith({
      instance,
      auditScope,
      canReadInferenceLogs: true,
      input: {
        kind: 'usage',
        format: 'csv',
        filter: {
          from,
          to: undefined,
          tokenIds: undefined,
          consumerIds: ['con_1'],
          modelSlugs: ['openai/gpt-5'],
          virtualModelIds: undefined,
          ruleIds: undefined,
          providerSlugs: undefined,
          connectionIds: undefined,
          statuses: ['failed'],
          sources: undefined
        },
        groupBy: 'model',
        interval: '1d',
        includeContent: undefined
      }
    });
    expect(await presented(result)).toEqual(presentedExport);
    expect(mocks.checkAccess).toHaveBeenCalledWith(
      expect.objectContaining({ possibleScopes: ['instance.ai_gateway:read'] })
    );
  });

  it('tells the service when the caller cannot read inference logs', async () => {
    mocks.checkAccess.mockImplementation(async ({ possibleScopes }) => {
      if (possibleScopes.includes('instance.ai_gateway.inference_log:read')) {
        throw new ServiceError(forbiddenError());
      }
    });

    await handler('create').run(request({ body: { kind: 'logs', format: 'jsonl' } }), context);

    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({ canReadInferenceLogs: false })
    );
  });

  it.each([
    [{ kind: 'everything', format: 'csv' }],
    [{ kind: 'usage', format: 'xlsx' }],
    [{ kind: 'usage', format: 'csv', interval: '1m' }],
    [{ kind: 'usage', format: 'csv', status: ['done'] }]
  ])('rejects an invalid body: %o', async body => {
    await expect(handler('create').run(request({ body }), context)).rejects.toMatchObject({
      data: { status: 400 }
    });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('requires the exports flag', async () => {
    mocks.getFlags.mockResolvedValue({
      'ai-gateway-enabled': true,
      'paid-ai-gateway': true,
      'ai-gateway-exports': false
    });

    await expect(
      handler('create').run(request({ body: { kind: 'usage', format: 'csv' } }), context)
    ).rejects.toMatchObject({ data: { status: 403 } });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('lists exports newest first', async () => {
    let result = await handler('list').run(request({ query: { limit: 10 } }), context);
    let paginator = mocks.list.mock.results[0]!.value;

    expect(mocks.list).toHaveBeenCalledWith({ instance });
    expect(paginator.run).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 10, order: 'desc' })
    );
    expect((await presented(result)).items).toEqual([presentedExport]);
  });

  it('gets one export', async () => {
    let result = await handler('get').run(
      request({ params: { exportId: 'agex_1' } }),
      context
    );

    expect(mocks.get).toHaveBeenCalledWith({ instance, exportId: 'agex_1' });
    expect(await presented(result)).toEqual(presentedExport);
  });
});
