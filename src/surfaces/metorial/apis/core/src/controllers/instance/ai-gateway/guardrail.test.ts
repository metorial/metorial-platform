import { declarePresenter } from '@metorial/presenter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Controller,
  Group,
  Handler,
  Path
} from '../../../../../../../../platform/packages/rest/src/controller';
import { introspectApi } from '../../../../../../../../platform/packages/rest/src/introspect';
import { v1AiGatewayGuardrailTestPresenter } from '../../../../../../../../platform/presenters/src/implementation/aiGateway/guardrail';
import { aiGatewayGuardrailTestType } from '../../../../../../../../platform/presenters/src/types';

let mocks = vi.hoisted(() => ({
  test: vi.fn(),
  checkAccess: vi.fn(),
  checkTargetAccess: vi.fn(),
  getFlags: vi.fn()
}));

vi.mock('@metorial/rest', () => ({ Controller, Group, Handler, Path }));

vi.mock('@metorial/module-ai-gateway', () => ({
  aiGatewayGuardrailService: { test: mocks.test }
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
  aiGatewayGuardrailTestPresenter: declarePresenter(aiGatewayGuardrailTestType, {
    mt_2025_01_01_dashboard: v1AiGatewayGuardrailTestPresenter,
    mt_2026_01_01_magnetar: v1AiGatewayGuardrailTestPresenter
  })
}));

let { aiGatewayGuardrailController } = await import('./guardrail');

let testHandler = () => {
  let handler = aiGatewayGuardrailController.handlers.test;
  if (!(handler instanceof Handler)) throw new Error('Expected a guardrail handler');

  return handler;
};

let instance = { oid: 7n, id: 'ins_1', project: { oid: 8n }, organization: { oid: 9n } };
let context = {
  instance,
  organization: instance.organization,
  project: instance.project,
  auditScope: { organizationOid: 9n }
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

let allFlags = {
  'ai-gateway-enabled': true,
  'paid-ai-gateway': true,
  'ai-gateway-guardrails': true
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getFlags.mockResolvedValue(allFlags);
  mocks.test.mockResolvedValue({
    object: 'ai_gateway#guardrail_test',
    blocked: false,
    matches: [{ check: 'pii', type: 'email', action: 'redact', start: 5, end: 21 }],
    redactedText: 'Mail [EMAIL_1]',
    truncated: false
  });
});

describe('ai gateway guardrail test', () => {
  it('maps the policy to the gateway input and presents the result', async () => {
    let result = await testHandler().run(
      request({
        text: 'Mail jane@example.com',
        policy: { blocked_terms: { input: 'flag', terms: ['falcon'] } }
      }),
      context
    );

    expect(mocks.test).toHaveBeenCalledWith({
      instance,
      input: {
        text: 'Mail jane@example.com',
        policy: {
          pii: undefined,
          secrets: undefined,
          blockedTerms: { input: 'flag', terms: ['falcon'] }
        }
      }
    });
    expect(await presented(result)).toEqual({
      object: 'ai_gateway.guardrail_test',
      blocked: false,
      matches: [{ check: 'pii', type: 'email', action: 'redact', start: 5, end: 21 }],
      redacted_text: 'Mail [EMAIL_1]',
      truncated: false
    });
    expect(mocks.checkAccess).toHaveBeenCalledWith(
      expect.objectContaining({ possibleScopes: ['instance.ai_gateway:read'] })
    );
  });

  it("uses the instance's policy when none is given", async () => {
    await testHandler().run(request({ text: 'Hello' }), context);

    expect(mocks.test).toHaveBeenCalledWith({
      instance,
      input: { text: 'Hello', policy: undefined }
    });
  });

  it('requires the guardrails flag', async () => {
    mocks.getFlags.mockResolvedValue({ ...allFlags, 'ai-gateway-guardrails': false });

    await expect(testHandler().run(request({ text: 'Hello' }), context)).rejects.toThrow();
    expect(mocks.test).not.toHaveBeenCalled();
  });
});

describe('ai gateway guardrail introspection', () => {
  it('tests with POST under the instance aliases', () => {
    let introspection = introspectApi({
      rootController: Controller.create(
        { name: 'Test', description: 'Test' },
        { guardrails: aiGatewayGuardrailController }
      ),
      displayVersion: 'mt_2026_01_01_magnetar',
      version: 'mt_2026_01_01_magnetar',
      isCurrent: true
    });
    let test = introspection.endpoints.find(
      endpoint => endpoint.path.sdkPath == 'aiGateway.guardrails.test'
    )!;

    expect(test.method).toBe('post');
    expect(test.allPaths.map((path: { path: string }) => path.path)).toEqual([
      '/ai-gateway/guardrails/test',
      '/instances/:instanceId/ai-gateway/guardrails/test',
      '/dashboard/instances/:instanceId/ai-gateway/guardrails/test'
    ]);
  });
});
