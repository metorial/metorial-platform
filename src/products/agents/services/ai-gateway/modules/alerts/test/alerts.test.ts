import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  db: {
    instance: { findUnique: vi.fn() },
    spendAlert: {
      findMany: vi.fn(),
      deleteMany: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn()
    },
    spendAlertTrigger: { findMany: vi.fn(), createMany: vi.fn() }
  },
  readUsage: vi.fn()
}));

vi.mock('@mtsrc/ai-gateway-db', () => ({
  db: mocks.db,
  getId: (kind: string) => ({ id: `${kind}_new` }),
  withTransaction: async (fn: (db: unknown) => unknown) => await fn(mocks.db)
}));

vi.mock('@mtsrc/ai-gateway-module-limits', () => ({
  limitUsageService: { read: mocks.readUsage }
}));

import { Events } from '@mtsrc/ai-gateway-events';
import { evaluateInstanceAlerts } from '../src/internal/evaluate';
import '../src/listeners';
import { spendAlertService } from '../src/services/spendAlert';

let windowStart = new Date(Date.UTC(2026, 10, 1));
let resetsAt = new Date(Date.UTC(2026, 11, 1));

let usage = (overrides: Record<string, unknown> = {}) => ({
  limitId: 'budget',
  metric: 'spend_usd',
  amount: 10,
  interval: '1mo',
  mode: 'monitor',
  used: 8.5,
  windowStart,
  resetsAt,
  ...overrides
});

let alert = (overrides: Record<string, unknown> = {}) => ({
  oid: 1n,
  id: 'agsa_1',
  scope: 'instance',
  limitId: 'budget',
  thresholds: [80, 100],
  consumerRef: null,
  token: null,
  ...overrides
});

let instanceOwner = { scope: 'instance' as const, instanceOid: 5n };
let spend = (id: string) => ({ id, metric: 'spend_usd' });

describe('alerts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.db.spendAlert.findMany.mockResolvedValue([]);
    mocks.db.spendAlert.count.mockResolvedValue(0);
    mocks.db.spendAlertTrigger.findMany.mockResolvedValue([]);
    mocks.db.spendAlertTrigger.createMany.mockImplementation(async ({ data }) => ({
      count: data.length
    }));
  });

  describe('limit list changes', () => {
    it('deletes alerts whose limit was removed', async () => {
      mocks.db.spendAlert.findMany.mockResolvedValue([
        { oid: 1n, limitId: 'budget' },
        { oid: 2n, limitId: 'gone' }
      ]);

      await Events.fire('limits.list.changed:after', {
        owner: instanceOwner,
        previousLimits: [spend('budget'), spend('gone')],
        limits: [spend('budget')]
      });

      expect(mocks.db.spendAlert.deleteMany).toHaveBeenCalledWith({
        where: { oid: { in: [2n] } }
      });
      expect(mocks.db.spendAlert.create).not.toHaveBeenCalled();
    });

    it('rejects turning an alerted limit into a non-spend limit', async () => {
      mocks.db.spendAlert.findMany.mockResolvedValue([{ oid: 1n, limitId: 'budget' }]);

      await expect(
        Events.fire('limits.list.changed:after', {
          owner: { scope: 'token', instanceOid: 5n, tokenOid: 7n },
          previousLimits: [spend('budget')],
          limits: [{ id: 'budget', metric: 'requests' }]
        })
      ).rejects.toThrow(/Remove them before changing its metric/);
      expect(mocks.db.spendAlert.deleteMany).not.toHaveBeenCalled();
    });

    it('creates the default alert for the first instance spend limit', async () => {
      await Events.fire('limits.list.changed:after', {
        owner: instanceOwner,
        previousLimits: [{ id: 'req', metric: 'requests' }],
        limits: [{ id: 'req', metric: 'requests' }, spend('budget')]
      });

      expect(mocks.db.spendAlert.create).toHaveBeenCalledWith({
        data: {
          id: 'spendAlert_new',
          scope: 'instance',
          limitId: 'budget',
          thresholds: [80, 100],
          notifyAdmins: true,
          memberRefs: [],
          instanceOid: 5n
        }
      });
    });

    it('creates no default alert when the instance already had alerts or a spend limit', async () => {
      mocks.db.spendAlert.findMany.mockResolvedValueOnce([{ oid: 1n, limitId: 'budget' }]);
      await Events.fire('limits.list.changed:after', {
        owner: instanceOwner,
        previousLimits: [],
        limits: [spend('budget')]
      });

      await Events.fire('limits.list.changed:after', {
        owner: instanceOwner,
        previousLimits: [spend('old')],
        limits: [spend('budget')]
      });

      expect(mocks.db.spendAlert.create).not.toHaveBeenCalled();
    });

    it('creates no default alert for token or consumer limits', async () => {
      await Events.fire('limits.list.changed:after', {
        owner: { scope: 'consumer', instanceOid: 5n, consumerRef: 'csm_1' },
        previousLimits: [],
        limits: [spend('budget')]
      });

      expect(mocks.db.spendAlert.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { scope: 'consumer', instanceOid: 5n, consumerRef: 'csm_1' }
        })
      );
      expect(mocks.db.spendAlert.create).not.toHaveBeenCalled();
    });
  });

  describe('evaluation', () => {
    let setup = (alerts: ReturnType<typeof alert>[], entries: ReturnType<typeof usage>[]) => {
      mocks.db.instance.findUnique.mockResolvedValue({
        oid: 5n,
        id: 'agin_1',
        archivedAt: null,
        project: { id: 'agpr_1', platformLimits: [] },
        spendAlerts: alerts
      });
      mocks.readUsage.mockResolvedValue({
        instance: entries,
        project: [],
        tokens: {},
        consumers: {}
      });
    };

    it('records the highest crossed threshold as the one to notify', async () => {
      setup([alert({ thresholds: [50, 80, 100] })], [usage({ used: 9 })]);

      let result = await evaluateInstanceAlerts({ instanceId: 'agin_1' });

      expect(result).toEqual({ created: 2 });
      expect(mocks.db.spendAlertTrigger.createMany).toHaveBeenCalledWith({
        skipDuplicates: true,
        data: [
          expect.objectContaining({ threshold: 50, notified: false }),
          expect.objectContaining({
            alertOid: 1n,
            threshold: 80,
            notified: true,
            windowStart,
            windowEnd: resetsAt,
            usedUsd: 9,
            limitUsd: 10,
            enforced: false
          })
        ]
      });
    });

    it('does not fire a threshold twice in the same window', async () => {
      setup([alert()], [usage()]);
      mocks.db.spendAlertTrigger.findMany.mockResolvedValue([
        { alertOid: 1n, windowStart, threshold: 80 }
      ]);

      let result = await evaluateInstanceAlerts({ instanceId: 'agin_1' });

      expect(result).toEqual({ created: 0 });
      expect(mocks.db.spendAlertTrigger.createMany).not.toHaveBeenCalled();
    });

    it('fires again once the window moved on', async () => {
      setup([alert()], [usage()]);
      mocks.db.spendAlertTrigger.findMany.mockResolvedValue([
        { alertOid: 1n, windowStart: new Date(Date.UTC(2026, 9, 1)), threshold: 80 }
      ]);

      let result = await evaluateInstanceAlerts({ instanceId: 'agin_1' });

      expect(result).toEqual({ created: 1 });
    });

    it('skips alerts whose usage is unknown', async () => {
      setup([alert()], [usage({ used: null })]);

      let result = await evaluateInstanceAlerts({ instanceId: 'agin_1' });

      expect(result).toEqual({ created: 0 });
      expect(mocks.db.spendAlertTrigger.findMany).not.toHaveBeenCalled();
    });

    it('reads token and consumer usage for their alerts', async () => {
      let token = { id: 'agtk_1', limits: [] };
      setup(
        [
          alert({ id: 'agsa_t', scope: 'token', token }),
          alert({ id: 'agsa_c', oid: 2n, scope: 'consumer', consumerRef: 'csm_1' })
        ],
        []
      );
      mocks.readUsage.mockResolvedValue({
        instance: [],
        project: [],
        tokens: { agtk_1: [usage({ used: 10, mode: 'enforce' })] },
        consumers: { csm_1: [usage({ used: 1 })] }
      });

      await evaluateInstanceAlerts({ instanceId: 'agin_1' });

      expect(mocks.readUsage).toHaveBeenCalledWith(
        expect.objectContaining({ tokens: [token], consumerRefs: ['csm_1'] })
      );
      expect(mocks.db.spendAlertTrigger.createMany).toHaveBeenCalledWith({
        skipDuplicates: true,
        data: [
          expect.objectContaining({ alertOid: 1n, threshold: 80, notified: false }),
          expect.objectContaining({
            alertOid: 1n,
            threshold: 100,
            notified: true,
            enforced: true
          })
        ]
      });
    });
  });

  describe('member removal', () => {
    it('drops the member and falls back to admins when no member is left', async () => {
      mocks.db.spendAlert.findMany.mockResolvedValue([
        { oid: 1n, notifyAdmins: false, memberRefs: ['om_1', 'om_2'] },
        { oid: 2n, notifyAdmins: false, memberRefs: ['om_1'] }
      ]);

      let result = await spendAlertService.removeMember({
        organization: { oid: 9n } as any,
        memberRef: 'om_1'
      });

      expect(result).toEqual({ updated: 2 });
      expect(mocks.db.spendAlert.update).toHaveBeenCalledWith({
        where: { oid: 1n },
        data: { memberRefs: ['om_2'], notifyAdmins: false }
      });
      expect(mocks.db.spendAlert.update).toHaveBeenCalledWith({
        where: { oid: 2n },
        data: { memberRefs: [], notifyAdmins: true }
      });
    });
  });
});
