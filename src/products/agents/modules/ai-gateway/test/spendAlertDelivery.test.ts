import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  gateway: {
    spendAlert: {
      pendingTriggers: vi.fn(),
      markDelivered: vi.fn(),
      removeMember: vi.fn()
    }
  },
  enabled: { value: true },
  db: {
    instance: { findFirst: vi.fn() },
    organizationMember: { findMany: vi.fn() },
    organizationNotification: { findFirst: vi.fn() }
  },
  createNotification: vi.fn(),
  findConsumersById: vi.fn(),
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

vi.mock('@metorial/module-consumer-core', () => ({
  consumerService: { findConsumersById: mocks.findConsumersById }
}));

vi.mock('../src/lib/client', () => ({
  getAiGateway: () => (mocks.enabled.value ? mocks.gateway : null),
  requireAiGateway: () => mocks.gateway,
  isAiGatewayEnabled: () => mocks.enabled.value,
  ignoreNotFound: async <T>(promise: Promise<T>) => await promise
}));

import { resolveAlertRecipientIds } from '../src/lib/spendAlertMembers';
import { buildSpendAlertNotification } from '../src/lib/spendAlertNotification';
import {
  deliverSpendAlertTrigger,
  spendAlertDeliveryCron,
  spendAlertDeliveryProcessor,
  spendAlertDeliveryQueue
} from '../src/queues/spendAlertDelivery';
import {
  spendAlertMemberRemovalQueue,
  spendAlertMemberRemovalQueueProcessor
} from '../src/queues/spendAlertMemberRemoval';

await import('../src/listeners/spendAlertMembers');

let organization = { oid: 1n, id: 'org_1', name: 'Acme' };
let instance = {
  oid: 3n,
  id: 'inst_1',
  slug: 'acme-production',
  name: 'Production',
  organization,
  project: { oid: 2n, id: 'proj_1' }
};

type Trigger = Parameters<typeof deliverSpendAlertTrigger>[0];

let trigger = (
  alert: Partial<Trigger['alert']> = {},
  overrides: Partial<Trigger> = {}
): Trigger => ({
  object: 'ai_gateway#spend_alert_trigger',
  id: 'agst_1',
  threshold: 80,
  usedUsd: 8.2,
  limitUsd: 10,
  windowStart: '2026-11-01T00:00:00.000Z',
  windowEnd: '2026-12-01T00:00:00.000Z',
  enforced: true,
  deliveredAt: null,
  createdAt: new Date().toISOString(),
  alert: {
    id: 'agsa_1',
    scope: 'token' as const,
    limitId: 'budget',
    token: { id: 'agtk_1', name: 'Backend' },
    consumerRef: null,
    notifyAdmins: true,
    memberRefs: [],
    ...alert
  },
  organization: { id: 'agor_1', ref: 'org_1' },
  instance: { id: 'agin_1', ref: 'inst_1', name: 'Production', projectId: 'agpr_1' },
  ...overrides
});

let notificationInput = (
  overrides: Partial<Parameters<typeof buildSpendAlertNotification>[0]> = {}
) =>
  buildSpendAlertNotification({
    triggerId: 'agst_1',
    spendAlertId: 'agsa_1',
    scope: 'instance',
    instance,
    token: null,
    consumer: null,
    threshold: 80,
    usedUsd: 8.2,
    limitUsd: 10,
    windowEnd: new Date('2026-12-01T00:00:00.000Z'),
    enforced: true,
    test: false,
    ...overrides
  });

let process = (data: any) => (spendAlertDeliveryProcessor as any).handler(data);

describe('ai-gateway spend alerts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.enabled.value = true;
    mocks.db.instance.findFirst.mockResolvedValue(instance);
    mocks.db.organizationMember.findMany.mockResolvedValue([{ id: 'om_admin' }]);
    mocks.db.organizationNotification.findFirst.mockResolvedValue(null);
    mocks.findConsumersById.mockResolvedValue([]);
    mocks.createNotification.mockResolvedValue({ id: 'onot_1' });
  });

  describe('recipients', () => {
    it('resolves admins and chosen members in one active, non-system query', async () => {
      mocks.db.organizationMember.findMany.mockResolvedValue([{ id: 'om_1' }, { id: 'om_2' }]);

      let ids = await resolveAlertRecipientIds({
        organization,
        notifyAdmins: true,
        memberIds: ['om_2', 'om_2']
      });

      expect(ids).toEqual(['om_1', 'om_2']);
      expect(mocks.db.organizationMember.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            organizationOid: 1n,
            status: 'active',
            user: { type: { not: 'system' } },
            OR: [{ role: 'admin' }, { id: { in: ['om_2'] } }]
          }
        })
      );
    });

    it('only asks for the chosen members when admins are not notified', async () => {
      await resolveAlertRecipientIds({
        organization,
        notifyAdmins: false,
        memberIds: ['om_2']
      });

      expect(mocks.db.organizationMember.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ OR: [{ id: { in: ['om_2'] } }] })
        })
      );
    });

    it('resolves no one without querying when there is no audience', async () => {
      let ids = await resolveAlertRecipientIds({
        organization,
        notifyAdmins: false,
        memberIds: []
      });

      expect(ids).toEqual([]);
      expect(mocks.db.organizationMember.findMany).not.toHaveBeenCalled();
    });
  });

  describe('notification content', () => {
    it('states the spend, the reset and that the limit blocks requests', () => {
      let notification = notificationInput();

      expect(notification.kind).toBe('ai_gateway.spend_alert.triggered');
      expect(notification.title).toBe('AI gateway spend reached 80% of its limit');
      expect(notification.message).toContain(
        'The AI gateway of Production has spent $8.20 of its $10.00 limit (82%)'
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

    it('says a monitor limit never blocks and links to the token usage', () => {
      let notification = notificationInput({
        scope: 'token',
        token: { id: 'agtk_1', name: 'Backend' },
        enforced: false
      });

      expect(notification.message).toContain('The token Backend has spent');
      expect(notification.message).toContain('never blocks requests');
      expect(notification.actions[0]!.action.path).toBe(
        '/acme-production/ai-gateway/usage?token_id=agtk_1'
      );
      expect(notification.payload).toMatchObject({ tokenId: 'agtk_1', enforced: false });
    });

    it('marks test notifications so they are not mistaken for a real trigger', () => {
      let notification = notificationInput({ triggerId: null, test: true });

      expect(notification.kind).toBe('ai_gateway.spend_alert.test');
      expect(notification.title).toMatch(/^\[Test\] /);
      expect(notification.payload).toMatchObject({ triggerId: null, test: true });
    });
  });

  describe('delivery', () => {
    it('the cron enqueues pending triggers keyed by their id', async () => {
      let pending = trigger();
      mocks.gateway.spendAlert.pendingTriggers.mockResolvedValue([pending]);

      await (spendAlertDeliveryCron as any).handler();

      expect(spendAlertDeliveryQueue.addManyWithOps).toHaveBeenCalledWith([
        { data: { trigger: pending }, opts: { id: 'agst_1' } }
      ]);
    });

    it('the cron does nothing while the gateway is not configured', async () => {
      mocks.enabled.value = false;

      await (spendAlertDeliveryCron as any).handler();

      expect(mocks.gateway.spendAlert.pendingTriggers).not.toHaveBeenCalled();
    });

    it('sends one notification to exactly the resolved members', async () => {
      mocks.db.organizationMember.findMany.mockResolvedValue([
        { id: 'om_admin' },
        { id: 'om_2' }
      ]);

      await process({ trigger: trigger({ memberRefs: ['om_2'] }) });

      expect(mocks.createNotification).toHaveBeenCalledTimes(1);
      expect(mocks.createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          organization,
          type: 'ai_gateway_spend_alert',
          onlyForMemberIds: ['om_admin', 'om_2'],
          input: expect.objectContaining({
            kind: 'ai_gateway.spend_alert.triggered',
            payload: expect.objectContaining({ triggerId: 'agst_1', tokenId: 'agtk_1' })
          })
        })
      );
      expect(mocks.gateway.spendAlert.markDelivered).toHaveBeenCalledWith({
        triggerIds: ['agst_1'],
        error: undefined
      });
    });

    it('never notifies the whole organization when no recipient is left', async () => {
      mocks.db.organizationMember.findMany.mockResolvedValue([]);
      let warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

      await process({ trigger: trigger() });

      expect(mocks.createNotification).not.toHaveBeenCalled();
      expect(mocks.gateway.spendAlert.markDelivered).toHaveBeenCalledWith({
        triggerIds: ['agst_1'],
        error: 'No organization member is left to notify.'
      });

      warn.mockRestore();
    });

    it('does not notify twice when a trigger is retried after it was sent', async () => {
      mocks.db.organizationNotification.findFirst.mockResolvedValue({ oid: 1n });

      await process({ trigger: trigger() });

      expect(mocks.createNotification).not.toHaveBeenCalled();
      expect(mocks.db.organizationNotification.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            kind: 'ai_gateway.spend_alert.triggered',
            payload: { path: ['triggerId'], equals: 'agst_1' }
          })
        })
      );
      expect(mocks.gateway.spendAlert.markDelivered).toHaveBeenCalledWith({
        triggerIds: ['agst_1'],
        error: undefined
      });
    });

    it('names the consumer of a consumer alert', async () => {
      mocks.findConsumersById.mockResolvedValue([{ id: 'csm_1', name: 'Jane' }]);

      let result = await deliverSpendAlertTrigger(
        trigger({ scope: 'consumer', token: null, consumerRef: 'csm_1' })
      );

      expect(result.delivered).toBe(true);
      expect(mocks.createNotification.mock.calls[0]![0].input.message).toContain(
        'The consumer Jane has spent'
      );
    });

    it('drops the trigger when the instance is gone', async () => {
      mocks.db.instance.findFirst.mockResolvedValue(null);

      let result = await deliverSpendAlertTrigger(trigger());

      expect(result).toEqual({ delivered: false, reason: 'The instance no longer exists.' });
    });

    it('retries a failed delivery, then gives up after a day', async () => {
      mocks.createNotification.mockRejectedValue(new Error('db down'));
      let error = vi.spyOn(console, 'error').mockImplementation(() => {});
      let warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

      await expect(process({ trigger: trigger() })).rejects.toThrow('db down');
      expect(mocks.gateway.spendAlert.markDelivered).not.toHaveBeenCalled();

      await process({
        trigger: trigger(
          {},
          { createdAt: new Date(Date.now() - 25 * 3_600_000).toISOString() }
        )
      });
      expect(mocks.gateway.spendAlert.markDelivered).toHaveBeenCalledWith({
        triggerIds: ['agst_1'],
        error: 'db down'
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

      expect(spendAlertMemberRemovalQueue.add).toHaveBeenCalledWith({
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

      expect(spendAlertMemberRemovalQueue.add).not.toHaveBeenCalled();
    });

    it('removes the member from the gateway alerts', async () => {
      await (spendAlertMemberRemovalQueueProcessor as any).handler({
        organizationId: 'org_1',
        memberId: 'om_2'
      });

      expect(mocks.gateway.spendAlert.removeMember).toHaveBeenCalledWith({
        organizationId: 'org_1',
        memberRef: 'om_2'
      });
    });
  });
});
