import { badRequestError, forbiddenError, ServiceError } from '@lowerdeck/error';
import { declarePresenter } from '@metorial/presenter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Controller,
  Group,
  Handler,
  Path
} from '../../../../../../../../platform/packages/rest/src/controller';
import { introspectApi } from '../../../../../../../../platform/packages/rest/src/introspect';
import { v1AiGatewayConsumerLimitsPresenter } from '../../../../../../../../platform/presenters/src/implementation/aiGateway/consumerLimits';
import { v1AiGatewaySpendAlertPresenter } from '../../../../../../../../platform/presenters/src/implementation/aiGateway/spendAlert';
import {
  aiGatewayConsumerLimitsType,
  aiGatewaySpendAlertType
} from '../../../../../../../../platform/presenters/src/types';

let mocks = vi.hoisted(() => ({
  spendAlert: {
    get: vi.fn(),
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    sendTest: vi.fn(),
    findMembers: vi.fn()
  },
  consumerLimits: { get: vi.fn(), set: vi.fn() },
  findForRefs: vi.fn(),
  checkAccess: vi.fn(),
  checkTargetAccess: vi.fn(),
  getFlags: vi.fn()
}));

vi.mock('@metorial/rest', () => ({ Controller, Group, Handler, Path }));

vi.mock('@metorial/module-ai-gateway', () => ({
  aiGatewayConsumerService: { findForRefs: mocks.findForRefs },
  aiGatewaySpendAlertService: mocks.spendAlert,
  aiGatewayConsumerLimitsService: mocks.consumerLimits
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
  aiGatewaySpendAlertPresenter: declarePresenter(aiGatewaySpendAlertType, {
    mt_2025_01_01_dashboard: v1AiGatewaySpendAlertPresenter,
    mt_2026_01_01_magnetar: v1AiGatewaySpendAlertPresenter
  }),
  aiGatewayConsumerLimitsPresenter: declarePresenter(aiGatewayConsumerLimitsType, {
    mt_2025_01_01_dashboard: v1AiGatewayConsumerLimitsPresenter,
    mt_2026_01_01_magnetar: v1AiGatewayConsumerLimitsPresenter
  })
}));

let { aiGatewaySpendAlertController } = await import('./spendAlert');
let { aiGatewayConsumerLimitsController } = await import('./consumerLimits');

let handler = <C extends { handlers: Record<string, unknown> }>(
  controller: C,
  method: keyof C['handlers']
) => {
  let found = controller.handlers[method as string];
  if (!(found instanceof Handler)) throw new Error(`Expected a ${String(method)} handler`);

  return found;
};

let instance = { oid: 7n, id: 'ins_1', project: { oid: 8n }, organization: { oid: 9n } };
let auditScope = { organizationOid: 9n };
let member = { oid: 11n, id: 'om_1' };
let context = {
  instance,
  organization: instance.organization,
  project: instance.project,
  auditScope,
  member
};

let windowStart = new Date('2026-11-01T00:00:00Z');
let resetsAt = new Date('2026-12-01T00:00:00Z');
let limitUsage = {
  limitId: 'budget',
  metric: 'spend_usd',
  amount: 100,
  interval: '1mo',
  mode: 'monitor',
  used: 42.5,
  windowStart,
  resetsAt
};

let spendAlert = {
  object: 'ai_gateway#spend_alert',
  id: 'agsa_1',
  scope: 'token',
  limitId: 'budget',
  token: { id: 'agtk_1', name: 'Backend' },
  consumerRef: null,
  limit: limitUsage,
  thresholds: [80, 100],
  notifyAdmins: true,
  memberRefs: ['om_2', 'om_gone'],
  enabled: true,
  lastTrigger: null,
  createdAt: new Date('2026-11-20T10:00:00Z'),
  updatedAt: new Date('2026-11-20T10:00:00Z')
};

let alertMember = { id: 'om_2', name: 'Grace', email: 'grace@example.com', role: 'member' };

let request = (input: {
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
  params?: Record<string, string>;
}) =>
  ({
    body: input.body ?? {},
    query: input.query ?? {},
    apiVersion: 'mt_2026_01_01_magnetar',
    auth: { type: 'machine' },
    params: input.params ?? { spendAlertId: 'agsa_1', consumerId: 'con_1' },
    sharedMiddlewareMemo: new Map()
  }) as any;

let presented = async (result: { response: any }) =>
  await result.response({ apiVersion: 'mt_2026_01_01_magnetar' }).run();

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getFlags.mockResolvedValue({ 'ai-gateway-enabled': true, 'paid-ai-gateway': true });
  mocks.findForRefs.mockResolvedValue({ get: () => null });
  mocks.spendAlert.findMembers.mockResolvedValue({
    list: (ids: string[]) => (ids.includes('om_2') ? [alertMember] : [])
  });
  mocks.spendAlert.get.mockResolvedValue(spendAlert);
  mocks.spendAlert.list.mockReturnValue({
    run: vi.fn().mockResolvedValue({
      items: [spendAlert],
      pagination: { hasMoreBefore: false, hasMoreAfter: false }
    })
  });
  mocks.spendAlert.create.mockResolvedValue(spendAlert);
  mocks.spendAlert.update.mockResolvedValue(spendAlert);
  mocks.spendAlert.delete.mockResolvedValue(spendAlert);
  mocks.spendAlert.sendTest.mockResolvedValue(spendAlert);
});

describe('ai gateway spend alerts', () => {
  it('presents the limit with its usage and only current members', async () => {
    let result = await handler(aiGatewaySpendAlertController, 'get').run(request({}), context);

    expect(mocks.spendAlert.get).toHaveBeenCalledWith({ instance, spendAlertId: 'agsa_1' });
    expect(await presented(result)).toEqual({
      object: 'ai_gateway.spend_alert',
      id: 'agsa_1',
      scope: 'token',
      token: { id: 'agtk_1', name: 'Backend' },
      consumer: null,
      limit: {
        id: 'budget',
        amount: 100,
        interval: '1mo',
        mode: 'monitor',
        used: 42.5,
        window_start: windowStart,
        resets_at: resetsAt
      },
      thresholds: [80, 100],
      notify_admins: true,
      members: [{ object: 'organization.member#preview', ...alertMember }],
      enabled: true,
      last_trigger: null,
      created_at: spendAlert.createdAt,
      updated_at: spendAlert.updatedAt
    });
  });

  it('maps the create body to the service input', async () => {
    await handler(aiGatewaySpendAlertController, 'create').run(
      request({
        body: {
          scope: 'consumer',
          limit_id: 'budget',
          consumer_id: 'con_1',
          thresholds: [50, 90],
          notify_admins: false,
          member_ids: ['om_2']
        }
      }),
      context
    );

    expect(mocks.spendAlert.create).toHaveBeenCalledWith({
      instance,
      auditScope,
      input: {
        scope: 'consumer',
        limitId: 'budget',
        tokenId: undefined,
        consumerId: 'con_1',
        thresholds: [50, 90],
        notifyAdmins: false,
        memberIds: ['om_2'],
        enabled: undefined
      }
    });
    expect(mocks.checkAccess).toHaveBeenCalledWith(
      expect.objectContaining({ possibleScopes: ['instance.ai_gateway:write'] })
    );
  });

  it.each([
    [{ scope: 'instance', limit_id: 'budget', thresholds: [] }],
    [{ scope: 'instance', limit_id: 'budget', thresholds: [0] }],
    [{ scope: 'instance', limit_id: 'budget', thresholds: [101] }],
    [{ scope: 'instance', limit_id: 'budget', thresholds: [10, 20, 30, 40, 50, 60] }],
    [{ scope: 'project', limit_id: 'budget', thresholds: [80] }]
  ])('rejects an invalid body: %o', async body => {
    await expect(
      handler(aiGatewaySpendAlertController, 'create').run(request({ body }), context)
    ).rejects.toMatchObject({ data: { status: 400 } });
    expect(mocks.spendAlert.create).not.toHaveBeenCalled();
  });

  it('passes unknown member ids on to the service, which rejects them', async () => {
    mocks.spendAlert.update.mockRejectedValue(
      new ServiceError(badRequestError({ message: 'These ids are not members' }))
    );

    await expect(
      handler(aiGatewaySpendAlertController, 'update').run(
        request({ body: { member_ids: ['om_x'] } }),
        context
      )
    ).rejects.toMatchObject({ data: { status: 400 } });
    expect(mocks.spendAlert.update).toHaveBeenCalledWith({
      instance,
      spendAlert,
      auditScope,
      input: {
        thresholds: undefined,
        notifyAdmins: undefined,
        memberIds: ['om_x'],
        enabled: undefined
      }
    });
  });

  it('filters the list and resolves consumers and members once per page', async () => {
    await handler(aiGatewaySpendAlertController, 'list').run(
      request({ query: { token_id: 'agtk_1' } }),
      context
    );

    expect(mocks.spendAlert.list).toHaveBeenCalledWith({
      instance,
      tokenId: 'agtk_1',
      consumerId: undefined
    });
    expect(mocks.findForRefs).toHaveBeenCalledTimes(1);
    expect(mocks.spendAlert.findMembers).toHaveBeenCalledWith({
      instance,
      spendAlerts: [spendAlert]
    });
  });

  it('sends the test to the calling member', async () => {
    await handler(aiGatewaySpendAlertController, 'test').run(request({}), context);

    expect(mocks.spendAlert.sendTest).toHaveBeenCalledWith({ instance, spendAlert, member });
  });

  it('deletes the loaded alert', async () => {
    await handler(aiGatewaySpendAlertController, 'delete').run(request({}), context);

    expect(mocks.spendAlert.delete).toHaveBeenCalledWith({ instance, spendAlert, auditScope });
  });

  it('rejects callers without write access', async () => {
    mocks.checkAccess.mockRejectedValue(new ServiceError(forbiddenError()));

    await expect(
      handler(aiGatewaySpendAlertController, 'delete').run(request({}), context)
    ).rejects.toMatchObject({ data: { status: 403 } });
    expect(mocks.spendAlert.delete).not.toHaveBeenCalled();
  });
});

describe('ai gateway consumer limits', () => {
  let consumer = { id: 'con_1', name: 'Ada', email: 'ada@example.com' };

  beforeEach(() => {
    let value = {
      consumer,
      consumerLimits: {
        consumerRef: 'con_1',
        limits: [
          { id: 'budget', metric: 'spend_usd', amount: 100, interval: '1mo', mode: 'monitor' }
        ],
        updatedAt: new Date('2026-11-20T10:00:00Z')
      },
      limitUsage: [limitUsage]
    };
    mocks.consumerLimits.get.mockResolvedValue(value);
    mocks.consumerLimits.set.mockResolvedValue(value);
  });

  it('presents the limits with their usage', async () => {
    let result = await handler(aiGatewayConsumerLimitsController, 'get').run(
      request({}),
      context
    );

    expect(mocks.consumerLimits.get).toHaveBeenCalledWith({ instance, consumerId: 'con_1' });
    expect(await presented(result)).toEqual({
      object: 'ai_gateway.consumer_limits',
      consumer: { object: 'consumer#preview', ...consumer },
      limits: [
        {
          id: 'budget',
          metric: 'spend_usd',
          amount: 100,
          interval: '1mo',
          mode: 'monitor',
          used: 42.5,
          window_start: windowStart,
          resets_at: resetsAt
        }
      ],
      updated_at: new Date('2026-11-20T10:00:00Z')
    });
  });

  it('replaces the limits', async () => {
    let limits = [{ metric: 'requests', amount: 10, interval: '1m', mode: 'enforce' }];

    await handler(aiGatewayConsumerLimitsController, 'update').run(
      request({ body: { limits } }),
      context
    );

    expect(mocks.consumerLimits.set).toHaveBeenCalledWith({
      instance,
      consumerId: 'con_1',
      auditScope,
      limits
    });
  });

  it('rejects a limit id the gateway cannot store', async () => {
    await expect(
      handler(aiGatewayConsumerLimitsController, 'update').run(
        request({
          body: {
            limits: [
              {
                id: 'Has Spaces',
                metric: 'requests',
                amount: 1,
                interval: '1m',
                mode: 'enforce'
              }
            ]
          }
        }),
        context
      )
    ).rejects.toMatchObject({ data: { status: 400 } });
  });
});

describe('ai gateway spend alert introspection', () => {
  let introspection = introspectApi({
    rootController: Controller.create(
      { name: 'Test', description: 'Test' },
      {
        spendAlerts: aiGatewaySpendAlertController,
        consumerLimits: aiGatewayConsumerLimitsController
      }
    ),
    displayVersion: 'mt_2026_01_01_magnetar',
    version: 'mt_2026_01_01_magnetar',
    isCurrent: true
  });

  it('exposes the test send and consumer limits under the instance aliases', () => {
    let endpoint = (sdkPath: string) =>
      introspection.endpoints.find(endpoint => endpoint.path.sdkPath == sdkPath)!;

    expect(endpoint('aiGateway.spendAlerts.test').method).toBe('post');
    expect(
      endpoint('aiGateway.consumerLimits.update').allPaths.map(
        (path: { path: string }) => path.path
      )
    ).toEqual([
      '/ai-gateway/consumers/:consumerId/limits',
      '/instances/:instanceId/ai-gateway/consumers/:consumerId/limits',
      '/dashboard/instances/:instanceId/ai-gateway/consumers/:consumerId/limits'
    ]);
  });
});
