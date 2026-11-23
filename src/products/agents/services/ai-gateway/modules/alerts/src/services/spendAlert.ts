import { badRequestError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import {
  db,
  getId,
  type Instance,
  type Organization,
  type Project,
  type SpendAlert,
  type SpendAlertScope
} from '@mtsrc/ai-gateway-db';
import { limitUsageService, type LimitUsage } from '@mtsrc/ai-gateway-module-limits';
import type { GatewayLimit } from '@mtsrc/ai-gateway-spec';
import { normalizeRecipients, normalizeThresholds } from '../lib/thresholds';

export let spendAlertInclude = {
  token: true,
  consumer: true,
  triggers: { where: { notified: true }, orderBy: { createdAt: 'desc' }, take: 1 }
} as const;

export let spendAlertTriggerInclude = {
  alert: {
    include: {
      token: true,
      consumer: true,
      instance: { include: { organization: true, project: true } }
    }
  }
} as const;

let maxPendingTriggers = 500;

let badRequest = (message: string) => new ServiceError(badRequestError({ message }));

class SpendAlertServiceImpl {
  async createSpendAlert(d: {
    instance: Instance;
    input: {
      scope: SpendAlertScope;
      limitId: string;
      tokenId?: string;
      consumerRef?: string;
      thresholds: number[];
      notifyAdmins?: boolean;
      memberRefs?: string[];
      enabled?: boolean;
    };
  }) {
    let owner = await this.resolveOwner({ instance: d.instance, ...d.input });
    this.assertSpendLimit({ limits: owner.limits, limitId: d.input.limitId });

    let thresholds = normalizeThresholds(d.input.thresholds);
    let recipients = normalizeRecipients({
      notifyAdmins: d.input.notifyAdmins ?? true,
      memberRefs: d.input.memberRefs ?? []
    });

    return await db.spendAlert.create({
      data: {
        ...getId('spendAlert'),
        scope: d.input.scope,
        limitId: d.input.limitId,
        tokenOid: owner.tokenOid,
        consumerOid: owner.consumerOid,
        thresholds,
        ...recipients,
        enabled: d.input.enabled ?? true,
        instanceOid: d.instance.oid
      },
      include: spendAlertInclude
    });
  }

  async getSpendAlertById(d: { instance: Instance; spendAlertId: string }) {
    let spendAlert = await db.spendAlert.findFirst({
      where: { id: d.spendAlertId, instanceOid: d.instance.oid },
      include: spendAlertInclude
    });
    if (!spendAlert) throw new ServiceError(notFoundError('spend_alert', d.spendAlertId));

    return spendAlert;
  }

  async listSpendAlerts(d: {
    instance: Instance;
    scope?: SpendAlertScope;
    tokenId?: string;
    consumerRef?: string;
  }) {
    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.spendAlert.findMany({
            ...opts,
            where: {
              instanceOid: d.instance.oid,
              scope: d.scope,
              token: d.tokenId ? { id: d.tokenId } : undefined,
              consumer: d.consumerRef ? { ref: d.consumerRef } : undefined
            },
            include: spendAlertInclude
          })
      )
    );
  }

  async updateSpendAlert(d: {
    spendAlert: SpendAlert;
    input: {
      thresholds?: number[];
      notifyAdmins?: boolean;
      memberRefs?: string[];
      enabled?: boolean;
    };
  }) {
    let recipients = normalizeRecipients({
      notifyAdmins: d.input.notifyAdmins ?? d.spendAlert.notifyAdmins,
      memberRefs: d.input.memberRefs ?? d.spendAlert.memberRefs
    });

    return await db.spendAlert.update({
      where: { oid: d.spendAlert.oid },
      data: {
        thresholds: d.input.thresholds && normalizeThresholds(d.input.thresholds),
        ...recipients,
        enabled: d.input.enabled
      },
      include: spendAlertInclude
    });
  }

  async deleteSpendAlert(d: { spendAlert: SpendAlert }) {
    await db.spendAlert.delete({ where: { oid: d.spendAlert.oid } });
    return d.spendAlert;
  }

  async getLimitUsage(d: {
    instance: Instance & { project: Project };
    spendAlerts: (SpendAlert & {
      token: { id: string; limits: GatewayLimit[] } | null;
      consumer: { ref: string } | null;
    })[];
  }) {
    let tokens = new Map(
      d.spendAlerts.flatMap(alert => (alert.token ? [[alert.token.id, alert.token]] : []))
    );
    let consumerRefs = [
      ...new Set(d.spendAlerts.flatMap(alert => (alert.consumer ? [alert.consumer.ref] : [])))
    ];

    let usage = await limitUsageService.read({
      instance: d.instance,
      tokens: [...tokens.values()],
      consumerRefs
    });

    return new Map(
      d.spendAlerts.map(alert => {
        let entries: LimitUsage[] =
          alert.scope == 'instance'
            ? usage.instance
            : alert.scope == 'token'
              ? (usage.tokens[alert.token?.id ?? ''] ?? [])
              : (usage.consumers[alert.consumer?.ref ?? ''] ?? []);

        return [alert.id, entries.find(entry => entry.limitId == alert.limitId) ?? null];
      })
    );
  }

  async removeMember(d: { organization: Organization; memberRef: string }) {
    let alerts = await db.spendAlert.findMany({
      where: {
        instance: { organizationOid: d.organization.oid },
        memberRefs: { has: d.memberRef }
      },
      select: { oid: true, notifyAdmins: true, memberRefs: true }
    });

    for (let alert of alerts) {
      let memberRefs = alert.memberRefs.filter(ref => ref != d.memberRef);

      await db.spendAlert.update({
        where: { oid: alert.oid },
        // Keeps the alert reachable when its last chosen member leaves.
        data: { memberRefs, notifyAdmins: alert.notifyAdmins || !memberRefs.length }
      });
    }

    return { updated: alerts.length };
  }

  async listPendingTriggers(d: { limit: number }) {
    return await db.spendAlertTrigger.findMany({
      where: { notified: true, deliveredAt: null },
      orderBy: { oid: 'asc' },
      take: Math.min(Math.max(d.limit, 1), maxPendingTriggers),
      include: spendAlertTriggerInclude
    });
  }

  async markTriggersDelivered(d: { triggerIds: string[]; error?: string }) {
    let result = await db.spendAlertTrigger.updateMany({
      where: { id: { in: d.triggerIds }, deliveredAt: null },
      data: { deliveredAt: new Date(), deliveryError: d.error }
    });

    return { updated: result.count };
  }

  private async resolveOwner(d: {
    instance: Instance;
    scope: SpendAlertScope;
    tokenId?: string;
    consumerRef?: string;
  }) {
    if (d.scope == 'instance') {
      if (d.tokenId || d.consumerRef) {
        throw badRequest('An instance spend alert does not take a token or consumer.');
      }

      return { limits: d.instance.limits, tokenOid: null, consumerOid: null };
    }

    if (d.scope == 'token') {
      if (!d.tokenId || d.consumerRef) {
        throw badRequest('A token spend alert needs a token id and no consumer.');
      }

      let token = await db.gatewayToken.findFirst({
        where: { id: d.tokenId, instanceOid: d.instance.oid }
      });
      if (!token) throw new ServiceError(notFoundError('gateway_token', d.tokenId));

      return { limits: token.limits, tokenOid: token.oid, consumerOid: null };
    }

    let consumerRef = d.consumerRef?.trim();
    if (!consumerRef || d.tokenId) {
      throw badRequest('A consumer spend alert needs a consumer and no token id.');
    }

    let consumer = await db.consumer.findFirst({
      where: { instanceOid: d.instance.oid, ref: consumerRef, deletedAt: null }
    });
    if (!consumer) throw new ServiceError(notFoundError('consumer', consumerRef));

    return { limits: consumer.limits, tokenOid: null, consumerOid: consumer.oid };
  }

  private assertSpendLimit(d: { limits: GatewayLimit[]; limitId: string }) {
    let limit = d.limits.find(limit => limit.id == d.limitId);
    if (!limit) throw badRequest(`There is no limit with the id ${d.limitId} on this scope.`);
    if (limit.metric != 'spend_usd') {
      throw badRequest(`The limit ${d.limitId} is not a spend limit.`);
    }
  }
}

export let spendAlertService = Service.create(
  'spendAlertService',
  () => new SpendAlertServiceImpl()
).build();
