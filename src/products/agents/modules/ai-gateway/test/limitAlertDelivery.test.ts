import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  gateway: {
    limitAlertTrigger: { pending: vi.fn(), markDelivered: vi.fn() },
    limitAlertRecipient: { removeMember: vi.fn() }
  },
  enabled: { value: true },
  db: {
    instance: { findFirst: vi.fn() },
    organizationMember: { findMany: vi.fn() }
  },
  createNotification: vi.fn(),
  findForRefs: vi.fn(),
  listeners: new Map<string, (event: any) => Promise<void>>()
}));

vi.mock('@metorial/queue', () => ({
  createQueue: vi.fn(config => ({
    name: config.name,
    add: vi.fn(),
    addManyWithOps: vi.fn(),
    process: vi.fn(handler => ({ handler }))
  })),
  combineQueueProcessors: vi.fn(processors => processors)
}));

vi.mock('@metorial/cron', () => ({
  createCron: vi.fn((config, handler) => ({ config, handler }))
}));

vi.mock('@metorial/db', () => ({
  db: mocks.db,
  addAfterTransactionHook: async (hook: () => unknown) => await hook()
}));

vi.mock('@metorial/fabric', () => ({
  Fabric: {
    listen: (event: string, handler: (event: any) => Promise<void>) =>
      mocks.listeners.set(event, handler)
  }
}));

vi.mock('@metorial/module-organization', () => ({
  notificationService: { createNotification: mocks.createNotification }
}));

vi.mock('../src/services/aiGatewayConsumer', () => ({
  aiGatewayConsumerService: { findForRefs: mocks.findForRefs }
}));

vi.mock('../src/lib/client', () => ({
  getAiGateway: () => (mocks.enabled.value ? mocks.gateway : null),
  requireAiGateway: () => mocks.gateway,
  isAiGatewayEnabled: () => mocks.enabled.value,
  ignoreNotFound: async <T>(promise: Promise<T>) => await promise
}));

import { buildLimitAlertNotification } from '../src/lib/limitAlertNotification';
import {
  deliverLimitAlertTrigger,
  limitAlertDeliveryCron,
  limitAlertDeliveryProcessor,
  limitAlertDeliveryQueue
} from '../src/queues/limitAlertDelivery';
import {
  limitAlertMemberRemovalQueue,
  limitAlertMemberRemovalQueueProcessor
} from '../src/queues/limitAlertMemberRemoval';

await import('../src/listeners/limitAlertMembers');

let organization = { oid: 1n, id: 'org_1', name: 'Acme' };
let instance = {
  oid: 3n,
  id: 'inst_1',
  slug: 'acme-production',
  name: 'Production',
  organization,
  project: { oid: 2n, id: 'proj_1' }
};

type Trigger = Parameters<typeof deliverLimitAlertTrigger>[0];

let trigger = (
  alert: Partial<Trigger['alert']> = {},
  overrides: Partial<Trigger> = {},
  limit: Partial<Trigger['limit']> = {}
): Trigger =>
  ({
    object: 'ai_gateway#limit_alert_trigger',
    id: 'aglt_1',
    metric: 'spend_usd',
    threshold: 80,
    used: 8.2,
    amount: 10,
    windowStart: '2026-11-01T00:00:00.000Z',
    windowEnd: '2026-12-01T00:00:00.000Z',
    enforced: true,
    deliveredAt: null,
    createdAt: new Date().toISOString(),
    alert: {
      id: 'agla_1',
      scope: 'token',
      memberRefs: [],
      instanceMemberRefs: [],
      ...alert
    },
    limit: {
      id: 'aglm_1',
      name: 'Monthly budget',
      metric: 'spend_usd',
      interval: '1mo',
      mode: 'enforce',
      token: { id: 'agtk_1', name: 'Backend' },
      consumerRef: null,
      ...limit
    },
    organization: { id: 'agor_1', ref: 'org_1' },
    instance: { id: 'agin_1', ref: 'inst_1', name: 'Production', projectId: 'agpr_1' },
    ...overrides
  }) as Trigger;

let notificationInput = (
  overrides: Partial<Parameters<typeof buildLimitAlertNotification>[0]> = {}
) =>
  buildLimitAlertNotification({
    triggerId: 'aglt_1',
    limitAlertId: 'agla_1',
    limitId: 'aglm_1',
    limitName: 'Monthly budget',
    scope: 'instance',
    instance,
    token: null,
    consumer: null,
    metric: 'spend_usd',
    threshold: 80,
    used: 8.2,
    amount: 10,
    windowEnd: new Date('2026-12-01T00:00:00.000Z'),
    enforced: true,
    test: false,
    ...overrides
  });

let process = (data: any) => (limitAlertDeliveryProcessor as any).handler(data);

describe('ai-gateway limit alerts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.enabled.value = true;
    mocks.db.instance.findFirst.mockResolvedValue(instance);
    mocks.db.organizationMember.findMany.mockImplementation(
      async (args: { where: { id: { in: string[] } } }) => args.where.id.in.map(id => ({ id }))
    );
    mocks.findForRefs.mockResolvedValue({ get: () => null });
    mocks.createNotification.mockResolvedValue({ id: 'onot_1' });
  });

  describe('notification content', () => {
    it('states the spend, the reset and that the limit blocks requests', () => {
      let notification = notificationInput();

      expect(notification.kind).toBe('ai_gateway.limit_alert.triggered');
      expect(notification.title).toBe('AI gateway spend reached 80% of its limit');
      expect(notification.message).toContain(
        'The AI gateway of Production has used $8.20 of its $10.00 spend limit (82%)'
      );
      expect(notification.message).toContain('Dec 1, 2026');
      expect(notification.message).toContain('Requests are rejected');
      expect(notification.actions).toEqual([
        {
          variant: 'primary',
          text: 'View usage',
          action: { type: 'navigate', path: '/acme-production/ai-gateway/usage' }
        }
      ]);
    });

    it('formats request and token limits as plain counts', () => {
      let notification = notificationInput({ metric: 'requests', used: 9000, amount: 10000 });

      expect(notification.title).toBe('AI gateway requests reached 80% of its limit');
      expect(notification.message).toContain('9,000 of its 10,000 requests limit (90%)');
    });

    it('says a monitor limit never blocks and links to the token usage', () => {
      let notification = notificationInput({
        scope: 'token',
        token: { id: 'agtk_1', name: 'Backend' },
        enforced: false
      });

      expect(notification.message).toContain('The token Backend has used');
      expect(notification.message).toContain('never blocks requests');
      expect(notification.actions[0]!.action.path).toBe(
        '/acme-production/ai-gateway/usage?token_id=agtk_1'
      );
      expect(notification.payload).toMatchObject({ tokenId: 'agtk_1', enforced: false });
    });

    it('marks test notifications so they are not mistaken for a real trigger', () => {
      let notification = notificationInput({ triggerId: null, test: true });

      expect(notification.kind).toBe('ai_gateway.limit_alert.test');
      expect(notification.title).toMatch(/^\[Test\] /);
      expect(notification.payload).toMatchObject({ triggerId: null, test: true });
    });
  });

  describe('delivery', () => {
    it('the cron enqueues pending triggers keyed by their id', async () => {
      let pending = trigger();
      mocks.gateway.limitAlertTrigger.pending.mockResolvedValue([pending]);

      await (limitAlertDeliveryCron as any).handler();

      expect(mocks.gateway.limitAlertTrigger.pending).toHaveBeenCalledWith({ limit: 500 });
      expect(limitAlertDeliveryQueue.addManyWithOps).toHaveBeenCalledWith([
        { data: { trigger: pending }, opts: { id: 'aglt_1' } }
      ]);
    });

    it('the cron does nothing while the gateway is not configured', async () => {
      mocks.enabled.value = false;

      await (limitAlertDeliveryCron as any).handler();

      expect(mocks.gateway.limitAlertTrigger.pending).not.toHaveBeenCalled();
    });

    it('notifies the union of alert and instance-wide recipients once', async () => {
      await process({
        trigger: trigger({
          memberRefs: ['om_1', 'om_2'],
          instanceMemberRefs: ['om_2', 'om_3']
        })
      });

      expect(mocks.createNotification).toHaveBeenCalledTimes(1);
      expect(mocks.createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          organization,
          type: 'ai_gateway_limit_alert',
          onlyForMemberIds: ['om_1', 'om_2', 'om_3'],
          dedupeKey: 'aglt_1',
          input: expect.objectContaining({
            kind: 'ai_gateway.limit_alert.triggered',
            payload: expect.objectContaining({ triggerId: 'aglt_1', tokenId: 'agtk_1' })
          })
        })
      );
      expect(mocks.gateway.limitAlertTrigger.markDelivered).toHaveBeenCalledWith({
        triggerIds: ['aglt_1'],
        error: undefined,
        recipientCount: 3
      });
    });

    it('resolves recipients without looking at their role', async () => {
      await process({ trigger: trigger({ memberRefs: ['om_member'] }) });

      let where = mocks.db.organizationMember.findMany.mock.calls[0]![0].where;
      expect(where).toEqual({
        organizationOid: 1n,
        status: 'active',
        user: { type: { not: 'system' } },
        id: { in: ['om_member'] }
      });
      expect(mocks.createNotification.mock.calls[0]![0].onlyForMemberIds).toEqual([
        'om_member'
      ]);
    });

    it('never notifies the whole organization when there is no recipient', async () => {
      let warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

      await process({ trigger: trigger() });

      expect(mocks.createNotification).not.toHaveBeenCalled();
      expect(mocks.gateway.limitAlertTrigger.markDelivered).toHaveBeenCalledWith({
        triggerIds: ['aglt_1'],
        error: 'no_recipients',
        recipientCount: 0
      });

      warn.mockRestore();
    });

    it('records no_recipients when every chosen member has left', async () => {
      mocks.db.organizationMember.findMany.mockResolvedValue([]);
      let warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

      await process({ trigger: trigger({ memberRefs: ['om_gone'] }) });

      expect(mocks.createNotification).not.toHaveBeenCalled();
      expect(mocks.gateway.limitAlertTrigger.markDelivered).toHaveBeenCalledWith(
        expect.objectContaining({ error: 'no_recipients' })
      );

      warn.mockRestore();
    });

    it('keys the notification by trigger so a redelivery cannot notify twice', async () => {
      await process({ trigger: trigger({ memberRefs: ['om_1'] }) });
      await process({ trigger: trigger({ memberRefs: ['om_1'] }) });

      let keys = mocks.createNotification.mock.calls.map(call => call[0].dedupeKey);
      expect(keys).toEqual(['aglt_1', 'aglt_1']);
    });

    it('names the consumer of a consumer limit', async () => {
      mocks.findForRefs.mockResolvedValue({ get: () => ({ id: 'csm_1', name: 'Jane' }) });

      let result = await deliverLimitAlertTrigger(
        trigger(
          { scope: 'consumer', memberRefs: ['om_1'] },
          {},
          { token: null, consumerRef: 'csm_1' }
        )
      );

      expect(result.delivered).toBe(true);
      expect(mocks.createNotification.mock.calls[0]![0].input.message).toContain(
        'The consumer Jane has used'
      );
    });

    it('drops the trigger when the instance is gone', async () => {
      mocks.db.instance.findFirst.mockResolvedValue(null);

      let result = await deliverLimitAlertTrigger(trigger({ memberRefs: ['om_1'] }));

      expect(result).toEqual({ delivered: false, reason: 'The instance no longer exists.' });
    });

    it('retries a failed delivery, then gives up after a day', async () => {
      mocks.createNotification.mockRejectedValue(new Error('db down'));
      let error = vi.spyOn(console, 'error').mockImplementation(() => {});
      let warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

      await expect(process({ trigger: trigger({ memberRefs: ['om_1'] }) })).rejects.toThrow(
        'db down'
      );
      expect(mocks.gateway.limitAlertTrigger.markDelivered).not.toHaveBeenCalled();

      await process({
        trigger: trigger(
          { memberRefs: ['om_1'] },
          { createdAt: new Date(Date.now() - 25 * 3_600_000).toISOString() }
        )
      });
      expect(mocks.gateway.limitAlertTrigger.markDelivered).toHaveBeenCalledWith({
        triggerIds: ['aglt_1'],
        error: 'db down',
        recipientCount: 0
      });

      error.mockRestore();
      warn.mockRestore();
    });
  });

  describe('member removal', () => {
    it('enqueues the cleanup when a member leaves', async () => {
      await mocks.listeners.get('organization.member.deleted:after')!({
        organization: { id: 'org_1' },
        member: { id: 'om_2' }
      });

      expect(limitAlertMemberRemovalQueue.add).toHaveBeenCalledWith({
        organizationId: 'org_1',
        memberId: 'om_2'
      });
    });

    it('skips the cleanup while the gateway is not configured', async () => {
      mocks.enabled.value = false;

      await mocks.listeners.get('organization.member.deleted:after')!({
        organization: { id: 'org_1' },
        member: { id: 'om_2' }
      });

      expect(limitAlertMemberRemovalQueue.add).not.toHaveBeenCalled();
    });

    it('removes the member from the gateway recipients', async () => {
      await (limitAlertMemberRemovalQueueProcessor as any).handler({
        organizationId: 'org_1',
        memberId: 'om_2'
      });

      expect(mocks.gateway.limitAlertRecipient.removeMember).toHaveBeenCalledWith({
        organizationId: 'org_1',
        memberRef: 'om_2'
      });
    });
  });
});
