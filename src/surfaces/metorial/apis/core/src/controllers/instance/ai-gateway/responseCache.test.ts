import { declarePresenter } from '@metorial/presenter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Controller,
  Group,
  Handler,
  Path
} from '../../../../../../../../platform/packages/rest/src/controller';
import { v1AiGatewayResponseCachePurgePresenter } from '../../../../../../../../platform/presenters/src/implementation/aiGateway/responseCache';
import { aiGatewayResponseCachePurgeType } from '../../../../../../../../platform/presenters/src/types';

let mocks = vi.hoisted(() => ({
  purge: vi.fn(),
  checkAccess: vi.fn(),
  checkTargetAccess: vi.fn(),
  getFlags: vi.fn()
}));

vi.mock('@metorial/rest', () => ({ Controller, Group, Handler, Path }));

vi.mock('@metorial/module-ai-gateway', () => ({
  aiGatewayResponseCacheService: { purge: mocks.purge }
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
  aiGatewayResponseCachePurgePresenter: declarePresenter(aiGatewayResponseCachePurgeType, {
    mt_2025_01_01_dashboard: v1AiGatewayResponseCachePurgePresenter,
    mt_2026_01_01_magnetar: v1AiGatewayResponseCachePurgePresenter
  })
}));

let { aiGatewayResponseCacheController } = await import('./responseCache');

let purgeHandler = () => {
  let handler = aiGatewayResponseCacheController.handlers.purge;
  if (!(handler instanceof Handler)) throw new Error('Expected a purge handler');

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

let request = (body: Record<string, unknown> = {}) =>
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

let enabledFlags = {
  'ai-gateway-enabled': true,
  'paid-ai-gateway': true,
  'ai-gateway-caching': true
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getFlags.mockResolvedValue(enabledFlags);
  mocks.purge.mockResolvedValue({ object: 'ai_gateway#response_cache.purged', purged: 3 });
});

describe('ai gateway response cache', () => {
  it('purges the whole instance', async () => {
    let result = await purgeHandler().run(request(), context);

    expect(mocks.purge).toHaveBeenCalledWith({ instance, auditScope, tokenId: undefined });
    expect(await presented(result)).toEqual({
      object: 'ai_gateway.response_cache.purge',
      token_id: null,
      purged_count: 3
    });
    expect(mocks.checkAccess).toHaveBeenCalledWith(
      expect.objectContaining({ possibleScopes: ['instance.ai_gateway:write'] })
    );
  });

  it('purges a single token', async () => {
    let result = await purgeHandler().run(request({ token_id: 'agtk_1' }), context);

    expect(mocks.purge).toHaveBeenCalledWith({ instance, auditScope, tokenId: 'agtk_1' });
    expect(await presented(result)).toMatchObject({ token_id: 'agtk_1', purged_count: 3 });
  });

  it('is unavailable without the caching flag', async () => {
    mocks.getFlags.mockResolvedValue({ ...enabledFlags, 'ai-gateway-caching': false });

    await expect(purgeHandler().run(request(), context)).rejects.toThrow();
    expect(mocks.purge).not.toHaveBeenCalled();
  });
});
