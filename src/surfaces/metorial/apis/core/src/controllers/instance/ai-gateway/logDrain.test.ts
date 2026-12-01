import { forbiddenError, ServiceError } from '@lowerdeck/error';
import { declarePresenter } from '@metorial/presenter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Controller,
  Group,
  Handler,
  Path
} from '../../../../../../../../platform/packages/rest/src/controller';
import { v1AiGatewayLogDrainPresenter } from '../../../../../../../../platform/presenters/src/implementation/aiGateway/logDrain';
import { aiGatewayLogDrainType } from '../../../../../../../../platform/presenters/src/types';

let mocks = vi.hoisted(() => ({
  get: vi.fn(),
  list: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  rotateSecret: vi.fn(),
  delete: vi.fn(),
  checkAccess: vi.fn(),
  checkTargetAccess: vi.fn(),
  getFlags: vi.fn()
}));

vi.mock('@metorial/rest', () => ({ Controller, Group, Handler, Path }));

vi.mock('@metorial/module-ai-gateway', () => ({
  aiGatewayLogDrainService: {
    get: mocks.get,
    list: mocks.list,
    create: mocks.create,
    update: mocks.update,
    rotateSecret: mocks.rotateSecret,
    delete: mocks.delete
  }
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
  aiGatewayLogDrainPresenter: declarePresenter(aiGatewayLogDrainType, {
    mt_2025_01_01_dashboard: v1AiGatewayLogDrainPresenter,
    mt_2026_01_01_magnetar: v1AiGatewayLogDrainPresenter
  })
}));

let { aiGatewayLogDrainController } = await import('./logDrain');

let drainHandler = (method: keyof typeof aiGatewayLogDrainController.handlers) => {
  let handler = aiGatewayLogDrainController.handlers[method];
  if (!(handler instanceof Handler)) throw new Error('Expected a log drain handler');

  return handler;
};

let instance = { oid: 7n, id: 'ins_1', project: { oid: 8n }, organization: { oid: 9n } };
let auditScope = { organizationOid: 9n };
let context = {
  instance,
  organization: instance.organization,
  project: instance.project,
  auditScope
};

let logDrain = {
  object: 'ai_gateway#log_drain',
  id: 'agld_1',
  name: 'Webhook',
  provider: 'webhook',
  organization: { id: 'agor_1', ref: 'org_1' },
  instance: { id: 'agin_1', ref: 'ins_1', projectId: 'agpr_1' },
  config: { url: 'https://hooks.example.com/aigw' },
  secretHint: '…wxyz',
  filter: { modelSlugs: ['openai/gpt-5'], statuses: ['failed'] },
  includeContent: false,
  status: 'active',
  statusMessage: null,
  lastDeliveredAt: null,
  lagSeconds: null,
  deletedAt: null,
  changedAt: new Date('2026-11-20T10:00:00Z'),
  createdAt: new Date('2026-11-20T09:00:00Z'),
  updatedAt: new Date('2026-11-20T11:00:00Z')
};

let request = (input: { query?: Record<string, unknown>; body?: Record<string, unknown> }) =>
  ({
    body: input.body ?? {},
    query: input.query ?? {},
    apiVersion: 'mt_2026_01_01_magnetar',
    auth: { type: 'machine' },
    params: { logDrainId: 'agld_1' },
    sharedMiddlewareMemo: new Map()
  }) as any;

let presented = async (result: { response: any }) =>
  await result.response({ apiVersion: 'mt_2026_01_01_magnetar' }).run();

let denyInferenceLogs = () =>
  mocks.checkAccess.mockImplementation(async ({ possibleScopes }: any) => {
    if (possibleScopes.includes('instance.ai_gateway.inference_log:read')) {
      throw new ServiceError(forbiddenError());
    }
  });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getFlags.mockResolvedValue({
    'ai-gateway-enabled': true,
    'paid-ai-gateway': true,
    'ai-gateway-log-drains': true
  });
  mocks.get.mockResolvedValue(logDrain);
  mocks.list.mockReturnValue({
    run: vi.fn().mockResolvedValue({
      items: [logDrain],
      pagination: { hasMoreBefore: false, hasMoreAfter: false }
    })
  });
  mocks.create.mockResolvedValue({
    ...logDrain,
    signingSecret: 'metorial_aigw_whsec_abcdwxyz'
  });
  mocks.update.mockResolvedValue(logDrain);
  mocks.rotateSecret.mockResolvedValue({
    ...logDrain,
    signingSecret: 'metorial_aigw_whsec_rotated'
  });
  mocks.delete.mockResolvedValue({ ...logDrain, deletedAt: new Date('2026-11-20T12:00:00Z') });
});

describe('ai gateway log drains', () => {
  it('maps the public body to the gateway input when creating', async () => {
    await drainHandler('create').run(
      request({
        body: {
          name: 'Webhook',
          provider: 'webhook',
          config: { url: 'https://hooks.example.com/aigw' },
          filter: { models: ['openai/gpt-5'], consumer_ids: ['csm_1'], cache_hit: false },
          include_content: true
        }
      }),
      context
    );

    expect(mocks.create).toHaveBeenCalledWith({
      instance,
      auditScope,
      canReadInferenceLogs: true,
      input: {
        name: 'Webhook',
        provider: 'webhook',
        config: { url: 'https://hooks.example.com/aigw' },
        secret: undefined,
        filter: expect.objectContaining({
          modelSlugs: ['openai/gpt-5'],
          consumerRefs: ['csm_1'],
          cacheHit: false
        }),
        includeContent: true
      }
    });
  });

  it('tells the service when the caller cannot read inference logs', async () => {
    denyInferenceLogs();

    await drainHandler('create').run(
      request({ body: { name: 'D', provider: 'datadog', config: { site: 'datadoghq.com' } } }),
      context
    );
    await drainHandler('update').run(request({ body: { include_content: true } }), context);

    expect(mocks.create.mock.calls[0]![0].canReadInferenceLogs).toBe(false);
    expect(mocks.update.mock.calls[0]![0].canReadInferenceLogs).toBe(false);
  });

  it('returns the signing secret only when it is created or rotated', async () => {
    let created = await presented(
      await drainHandler('create').run(
        request({ body: { name: 'W', provider: 'webhook', config: { url: 'https://a.io' } } }),
        context
      )
    );
    let rotated = await presented(
      await drainHandler('rotateSecret').run(request({}), context)
    );
    let fetched = await presented(await drainHandler('get').run(request({}), context));

    expect(created.signing_secret).toBe('metorial_aigw_whsec_abcdwxyz');
    expect(rotated.signing_secret).toBe('metorial_aigw_whsec_rotated');
    expect(fetched).not.toHaveProperty('signing_secret');
  });

  it('presents the drain in snake case without secrets or internal refs', async () => {
    let body = await presented(await drainHandler('get').run(request({}), context));

    expect(body).toEqual({
      object: 'ai_gateway.log_drain',
      id: 'agld_1',
      name: 'Webhook',
      provider: 'webhook',
      config: { url: 'https://hooks.example.com/aigw' },
      secret_hint: '…wxyz',
      filter: {
        token_ids: null,
        consumer_ids: null,
        models: ['openai/gpt-5'],
        virtual_model_ids: null,
        rule_ids: null,
        providers: null,
        provider_connection_ids: null,
        connection_owner: null,
        statuses: ['failed'],
        sources: null,
        cache_hit: null,
        guardrail: null
      },
      include_content: false,
      status: 'active',
      status_message: null,
      last_delivered_at: null,
      lag_seconds: null,
      created_at: logDrain.createdAt,
      updated_at: logDrain.changedAt
    });
  });

  it('pauses and resumes through status', async () => {
    await drainHandler('update').run(request({ body: { status: 'paused' } }), context);

    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        logDrain,
        input: expect.objectContaining({ status: 'paused' })
      })
    );
  });

  it('rejects unknown providers and statuses', async () => {
    await expect(
      drainHandler('create').run(
        request({ body: { name: 'X', provider: 'kafka', config: {} } }),
        context
      )
    ).rejects.toMatchObject({ data: { status: 400 } });
    await expect(
      drainHandler('update').run(request({ body: { status: 'paused_by_error' } }), context)
    ).rejects.toMatchObject({ data: { status: 400 } });

    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('is hidden behind the log drain flag', async () => {
    mocks.getFlags.mockResolvedValue({
      'ai-gateway-enabled': true,
      'paid-ai-gateway': true,
      'ai-gateway-log-drains': false
    });

    await expect(drainHandler('list').run(request({}), context)).rejects.toMatchObject({
      data: { status: 403 }
    });
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it('rejects callers without write access', async () => {
    mocks.checkAccess.mockRejectedValue(new ServiceError(forbiddenError()));

    await expect(drainHandler('delete').run(request({}), context)).rejects.toMatchObject({
      data: { status: 403 }
    });
    expect(mocks.delete).not.toHaveBeenCalled();
  });
});

describe('ai gateway log drain introspection', () => {
  it('exposes every route under the instance aliases', async () => {
    let { introspectApi } =
      await import('../../../../../../../../platform/packages/rest/src/introspect');
    let introspection = introspectApi({
      rootController: Controller.create(
        { name: 'Test', description: 'Test' },
        { logDrains: aiGatewayLogDrainController }
      ),
      displayVersion: 'mt_2026_01_01_magnetar',
      version: 'mt_2026_01_01_magnetar',
      isCurrent: true
    });

    let rotate = introspection.endpoints.find(
      endpoint => endpoint.path.sdkPath == 'aiGateway.logDrains.rotateSecret'
    )!;

    expect(rotate.method).toBe('post');
    expect(rotate.allPaths.map((path: { path: string }) => path.path)).toEqual([
      '/ai-gateway/log-drains/:logDrainId/rotate-secret',
      '/instances/:instanceId/ai-gateway/log-drains/:logDrainId/rotate-secret',
      '/dashboard/instances/:instanceId/ai-gateway/log-drains/:logDrainId/rotate-secret'
    ]);
  });
});
