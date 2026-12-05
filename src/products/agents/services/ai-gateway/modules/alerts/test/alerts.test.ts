import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  db: {
    limit: { findFirst: vi.fn() },
    limitAlert: {
      findMany: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      findFirst: vi.fn(),
      updateMany: vi.fn()
    },
    limitAlertRecipient: { createMany: vi.fn(), deleteMany: vi.fn() },
    instanceAlertRecipient: { deleteMany: vi.fn() },
    limitAlertTrigger: { findMany: vi.fn(), createMany: vi.fn() }
  },
  readLimits: vi.fn()
}));

vi.mock('@mtsrc/ai-gateway-db', () => ({
  db: mocks.db,
  getId: (kind: string) => ({ oid: 1n, id: `${kind}_new` }),
  withTransaction: async (fn: (db: unknown) => unknown) => await fn(mocks.db)
}));

vi.mock('@mtsrc/ai-gateway-module-limits', () => ({
  limitOwnerInclude: {},
  limitCounterOf: (_instance: unknown, limit: { ruleset: { kind: string } }) =>
    limit.ruleset.kind == 'shared' ? null : { scope: 'instance', scopeId: 'agin_1' },
  limitUsageService: { readLimits: mocks.readLimits }
}));

import { Events } from '@mtsrc/ai-gateway-events';

let globalPoolLimit = {
  oid: 2n,
  pool: 'shared',
  ruleset: { kind: 'global', ownerToken: null, ownerConsumer: null }
};
import { evaluateLimitAlerts } from '../src/internal/evaluate';
import '../src/listeners';
import { limitAlertService } from '../src/services/limitAlert';
import { limitAlertRecipientService } from '../src/services/limitAlertRecipient';

let now = new Date(Date.UTC(2026, 10, 10, 12));
let windowStart = new Date(Date.UTC(2026, 10, 1));
let resetsAt = new Date(Date.UTC(2026, 11, 1));

let usage = (overrides: Record<string, unknown> = {}) => ({
  limitId: 'aglm_1',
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
  id: 'agla_1',
  thresholds: [80, 100],
  enabled: true,
  limit: { id: 'aglm_1', metric: 'spend_usd' },
  instance: { archivedAt: null },
  ...overrides
});

let instance = { oid: 5n, id: 'agin_1' } as any;

describe('limit alerts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.db.limitAlert.findMany.mockResolvedValue([]);
    mocks.db.limitAlert.count.mockResolvedValue(0);
    mocks.db.limitAlertTrigger.findMany.mockResolvedValue([]);
    mocks.db.limitAlertTrigger.createMany.mockImplementation(async ({ data }) => ({
      count: data.length
    }));
  });

  describe('evaluation', () => {
    let setup = (alerts: ReturnType<typeof alert>[], entries: Record<string, unknown>[]) => {
      mocks.db.limitAlert.findMany.mockResolvedValue(alerts);
      mocks.readLimits.mockResolvedValue(
        new Map(entries.map(entry => [entry.limitId as string, entry]))
      );
    };

    it('records the highest crossed threshold as the one to notify', async () => {
      setup([alert({ thresholds: [50, 80, 100] })], [usage({ used: 9 })]);

      let result = await evaluateLimitAlerts({ alertOids: [1n], now });

      expect(result).toEqual({ created: 2, evaluated: 1 });
      expect(mocks.db.limitAlertTrigger.createMany).toHaveBeenCalledWith({
        skipDuplicates: true,
        data: [
          expect.objectContaining({ threshold: 50, notified: false }),
          expect.objectContaining({
            alertOid: 1n,
            metric: 'spend_usd',
            threshold: 80,
            notified: true,
            windowStart,
            windowEnd: resetsAt,
            used: 9,
            amount: 10,
            enforced: false
          })
        ]
      });
    });

    it('alerts on metrics other than spend', async () => {
      setup(
        [alert({ limit: { id: 'aglm_1', metric: 'requests' } })],
        [usage({ metric: 'requests', amount: 100, used: 90 })]
      );

      let result = await evaluateLimitAlerts({ alertOids: [1n], now });

      expect(result.created).toBe(1);
      expect(mocks.db.limitAlertTrigger.createMany).toHaveBeenCalledWith({
        skipDuplicates: true,
        data: [expect.objectContaining({ metric: 'requests', used: 90, amount: 100 })]
      });
    });

    it('does not fire a threshold twice in the same window', async () => {
      setup([alert()], [usage()]);
      mocks.db.limitAlertTrigger.findMany.mockResolvedValue([
        { alertOid: 1n, windowStart, threshold: 80 }
      ]);

      let result = await evaluateLimitAlerts({ alertOids: [1n], now });

      expect(result.created).toBe(0);
      expect(mocks.db.limitAlertTrigger.createMany).not.toHaveBeenCalled();
    });

    it('fires again once the window moved on', async () => {
      setup([alert()], [usage()]);
      mocks.db.limitAlertTrigger.findMany.mockResolvedValue([
        { alertOid: 1n, windowStart: new Date(Date.UTC(2026, 9, 1)), threshold: 80 }
      ]);

      let result = await evaluateLimitAlerts({ alertOids: [1n], now });

      expect(result.created).toBe(1);
    });

    it('retries later when usage cannot be read', async () => {
      setup([alert()], [usage({ used: null })]);

      let result = await evaluateLimitAlerts({ alertOids: [1n], now });

      expect(result).toEqual({ created: 0, evaluated: 0 });
      expect(mocks.db.limitAlertTrigger.findMany).not.toHaveBeenCalled();
      expect(mocks.db.limitAlert.updateMany).toHaveBeenCalledWith({
        where: { oid: { in: [1n] } },
        data: { nextEvaluateAt: new Date(now.getTime() + 5 * 60_000) }
      });
    });

    it('schedules the next evaluation after the current one', async () => {
      setup([alert()], [usage({ used: 1 })]);

      await evaluateLimitAlerts({ alertOids: [1n], now });

      expect(mocks.db.limitAlert.updateMany).toHaveBeenCalledWith({
        where: { oid: { in: [1n] } },
        data: { nextEvaluateAt: new Date(now.getTime() + 5 * 60_000) }
      });
    });

    it('parks alerts of archived instances', async () => {
      setup([alert({ instance: { archivedAt: new Date() } })], []);

      let result = await evaluateLimitAlerts({ alertOids: [1n], now });

      expect(result.evaluated).toBe(0);
      expect(mocks.readLimits).toHaveBeenCalledWith(expect.objectContaining({ limits: [] }));
    });
  });

  describe('creating alerts', () => {
    it('rejects alerts for a limit of another instance', async () => {
      mocks.db.limit.findFirst.mockResolvedValue(null);

      await expect(
        limitAlertService.createLimitAlert({
          instance,
          input: { limitId: 'aglm_gone', thresholds: [80] }
        })
      ).rejects.toThrow();
      expect(mocks.db.limitAlert.create).not.toHaveBeenCalled();
    });

    it('caps the alerts of an instance', async () => {
      mocks.db.limit.findFirst.mockResolvedValue(globalPoolLimit);
      mocks.db.limitAlert.count.mockResolvedValue(1000);

      await expect(
        limitAlertService.createLimitAlert({
          instance,
          input: { limitId: 'aglm_1', thresholds: [80] }
        })
      ).rejects.toThrow(/at most 1000/);
      expect(mocks.db.limitAlert.create).not.toHaveBeenCalled();
    });

    it('rejects limits that count per member', async () => {
      mocks.db.limit.findFirst.mockResolvedValue({
        oid: 2n,
        pool: 'member',
        ruleset: { kind: 'shared', ownerToken: null, ownerConsumer: null }
      });

      await expect(
        limitAlertService.createLimitAlert({
          instance,
          input: { limitId: 'aglm_1', thresholds: [80] }
        })
      ).rejects.toThrow(/single counter/);
    });

    it('creates the initial recipients', async () => {
      mocks.db.limit.findFirst.mockResolvedValue({
        oid: 2n,
        pool: 'member',
        ruleset: { kind: 'custom', ownerToken: { id: 'agtk_1' }, ownerConsumer: null }
      });
      mocks.db.limitAlert.create.mockResolvedValue({ oid: 3n, id: 'agla_new' });
      mocks.db.limitAlert.findFirst.mockResolvedValue({ id: 'agla_new' });

      await limitAlertService.createLimitAlert({
        instance,
        input: {
          limitId: 'aglm_1',
          thresholds: [100, 80],
          memberRefs: ['om_1', 'om_1', 'om_2']
        }
      });

      expect(mocks.db.limitAlert.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          thresholds: [80, 100],
          limitOid: 2n,
          instanceOid: 5n
        })
      });
      expect(mocks.db.limitAlertRecipient.createMany).toHaveBeenCalledWith({
        skipDuplicates: true,
        data: [
          expect.objectContaining({ memberRef: 'om_1', alertOid: 3n }),
          expect.objectContaining({ memberRef: 'om_2', alertOid: 3n })
        ]
      });
    });
  });

  describe('listeners', () => {
    it('disables alerts of deleted consumers', async () => {
      await Events.fire('access.consumers.deleted:after', { consumerOids: [9n] });

      expect(mocks.db.limitAlert.updateMany).toHaveBeenCalledWith({
        where: { limit: { ruleset: { ownerConsumerOid: { in: [9n] } } }, enabled: true },
        data: { enabled: false }
      });
    });

    it('re-evaluates the alerts of an updated limit right away', async () => {
      await Events.fire('limits.limit.updated:after', { limitOid: 4n });

      expect(mocks.db.limitAlert.updateMany).toHaveBeenCalledWith({
        where: { limitOid: 4n },
        data: { nextEvaluateAt: null }
      });
    });
  });

  describe('member removal', () => {
    it('removes the member from alert and instance-wide recipients of the organization', async () => {
      mocks.db.limitAlertRecipient.deleteMany.mockResolvedValue({ count: 2 });
      mocks.db.instanceAlertRecipient.deleteMany.mockResolvedValue({ count: 1 });

      let result = await limitAlertRecipientService.removeMember({
        organization: { oid: 9n },
        memberRef: 'om_1'
      });

      expect(result).toEqual({ alertRecipients: 2, instanceRecipients: 1 });
      expect(mocks.db.limitAlertRecipient.deleteMany).toHaveBeenCalledWith({
        where: { memberRef: 'om_1', alert: { instance: { organizationOid: 9n } } }
      });
      expect(mocks.db.instanceAlertRecipient.deleteMany).toHaveBeenCalledWith({
        where: { memberRef: 'om_1', instance: { organizationOid: 9n } }
      });
    });
  });
});
