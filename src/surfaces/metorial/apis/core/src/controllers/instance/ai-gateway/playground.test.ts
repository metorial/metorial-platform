import { forbiddenError, ServiceError } from '@lowerdeck/error';
import { declarePresenter } from '@metorial/presenter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Controller,
  Group,
  Handler,
  Path
} from '../../../../../../../../platform/packages/rest/src/controller';
import { v1AiGatewayPlaygroundSessionPresenter } from '../../../../../../../../platform/presenters/src/implementation/aiGateway/playground';
import { aiGatewayPlaygroundSessionType } from '../../../../../../../../platform/presenters/src/types';

let mocks = vi.hoisted(() => ({
  createSession: vi.fn(),
  checkAccess: vi.fn(),
  checkTargetAccess: vi.fn(),
  getFlags: vi.fn()
}));

vi.mock('@metorial/rest', () => ({ Controller, Group, Handler, Path }));

vi.mock('@metorial/module-ai-gateway', () => ({
  aiGatewayPlaygroundService: { createSession: mocks.createSession }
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
  aiGatewayPlaygroundSessionPresenter: declarePresenter(aiGatewayPlaygroundSessionType, {
    mt_2025_01_01_dashboard: v1AiGatewayPlaygroundSessionPresenter,
    mt_2026_01_01_magnetar: v1AiGatewayPlaygroundSessionPresenter
  })
}));

let { aiGatewayPlaygroundController } = await import('./playground');

let sessionHandler = () => {
  let handler = aiGatewayPlaygroundController.handlers.createSession;
  if (!(handler instanceof Handler)) throw new Error('Expected a playground handler');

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

let createdAt = new Date('2026-11-23T10:00:00.000Z');
let expiresAt = new Date('2026-11-23T10:15:00.000Z');

let session = {
  object: 'ai_gateway#playground_session',
  id: 'agtk_play',
  secret: 'mtgw_play_secret',
  session: {},
  expiresAt,
  createdAt,
  inferenceUrl: 'https://ai.metorial.test',
  dialects: [
    { dialect: 'openai_chat', path: '/v1/chat/completions' },
    { dialect: 'anthropic_messages', path: '/v1/messages' }
  ]
};

let request = (body: Record<string, unknown>) =>
  ({
    body,
    query: {},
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
  mocks.createSession.mockResolvedValue(session);
});

describe('ai gateway playground sessions', () => {
  it('creates a session for a draft with forced signals and presents the token', async () => {
    let result = await sessionHandler().run(
      request({
        virtual_model_id: 'agvm_1',
        draft_definition: {
          rules: [],
          default: { models: [{ model: 'anthropic/claude-sonnet-5.5' }] }
        },
        forced_signals: { complexity: { type: 'score', level: 2 } },
        metadata: { session: 'test-tab' }
      }),
      context
    );

    expect(mocks.createSession).toHaveBeenCalledWith({
      instance,
      auditScope,
      input: {
        virtualModel: {
          id: 'agvm_1',
          versionId: undefined,
          draftDefinition: expect.objectContaining({
            rules: [],
            default: expect.objectContaining({
              models: [{ model: 'anthropic/claude-sonnet-5.5', weight: undefined }]
            })
          }),
          forcedSignals: { complexity: { type: 'score', level: 2 } }
        },
        metadata: { session: 'test-tab' }
      }
    });
    expect(await presented(result)).toEqual({
      object: 'ai_gateway.playground_session',
      token: 'mtgw_play_secret',
      expires_at: expiresAt,
      inference_url: 'https://ai.metorial.test',
      dialects: [
        { dialect: 'openai_chat', path: '/v1/chat/completions' },
        { dialect: 'anthropic_messages', path: '/v1/messages' }
      ],
      created_at: createdAt
    });
    expect(mocks.checkAccess).toHaveBeenCalledWith(
      expect.objectContaining({ possibleScopes: ['instance.ai_gateway:write'] })
    );
  });

  it('creates a plain session without a virtual model', async () => {
    await sessionHandler().run(request({}), context);

    expect(mocks.createSession).toHaveBeenCalledWith({
      instance,
      auditScope,
      input: { virtualModel: undefined, metadata: undefined }
    });
  });

  it.each([
    [{ version_id: 'agvv_1' }],
    [{ forced_signals: { complexity: { type: 'score', level: 1 } } }]
  ])('rejects virtual model settings without virtual_model_id: %o', async body => {
    await expect(sessionHandler().run(request(body), context)).rejects.toMatchObject({
      data: { status: 400 }
    });
    expect(mocks.createSession).not.toHaveBeenCalled();
  });

  it('rejects callers without write access', async () => {
    mocks.checkAccess.mockRejectedValue(new ServiceError(forbiddenError()));

    await expect(sessionHandler().run(request({}), context)).rejects.toMatchObject({
      data: { status: 403 }
    });
    expect(mocks.createSession).not.toHaveBeenCalled();
  });
});
