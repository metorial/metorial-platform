import { badRequestError, conflictError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import {
  db,
  getId,
  withTransaction,
  type Instance,
  type LimitAlert,
  type Prisma
} from '@mtsrc/ai-gateway-db';
import { limitCounterOf, limitOwnerInclude } from '@mtsrc/ai-gateway-module-limits';
import { maxLimitAlertsPerInstance } from '@mtsrc/ai-gateway-spec';
import { normalizeThresholds } from '../lib/thresholds';

export let maxRecipientPreviews = 50;

export let limitDisplayInclude = {
  ruleset: {
    include: {
      ownerToken: { select: { id: true, name: true } },
      ownerConsumer: { select: { ref: true, name: true } }
    }
  }
} as const;

export let limitAlertInclude = {
  limit: { include: limitDisplayInclude },
  _count: { select: { recipients: true } },
  recipients: {
    select: { memberRef: true },
    orderBy: { oid: 'asc' },
    take: maxRecipientPreviews
  },
  triggers: { where: { notified: true }, orderBy: { createdAt: 'desc' }, take: 1 }
} as const;

export let maxInitialRecipients = 50;

class LimitAlertServiceImpl {
  async createLimitAlert(d: {
    instance: Instance;
    input: {
      limitId: string;
      name?: string | null;
      thresholds: number[];
      enabled?: boolean;
      memberRefs?: string[];
    };
    createdByRef?: string;
  }) {
    let limit = await db.limit.findFirst({
      where: { id: d.input.limitId, instanceOid: d.instance.oid },
      include: limitOwnerInclude
    });
    if (!limit) throw new ServiceError(notFoundError('limit', d.input.limitId));

    // Alerts watch one counter; a per-member or group-pool limit of a shared ruleset has one
    // counter per member or group instead.
    if (!limitCounterOf(d.instance, limit)) {
      throw new ServiceError(
        badRequestError({
          message:
            'Alerts can only watch limits with a single counter: global shared pools and token or consumer limits.'
        })
      );
    }

    let thresholds = normalizeThresholds(d.input.thresholds);
    let memberRefs = [...new Set(d.input.memberRefs ?? [])];

    let existing = await db.limitAlert.count({ where: { instanceOid: d.instance.oid } });
    if (existing >= maxLimitAlertsPerInstance) {
      throw new ServiceError(
        conflictError({
          message: `An instance can have at most ${maxLimitAlertsPerInstance} limit alerts.`
        })
      );
    }

    let alert = await withTransaction(async db => {
      let alert = await db.limitAlert.create({
        data: {
          ...getId('limitAlert'),
          name: d.input.name ?? null,
          thresholds,
          enabled: d.input.enabled ?? true,
          createdByRef: d.createdByRef,
          limitOid: limit.oid,
          instanceOid: d.instance.oid
        }
      });

      if (memberRefs.length) {
        await db.limitAlertRecipient.createMany({
          data: memberRefs.map(memberRef => ({
            ...getId('limitAlertRecipient'),
            memberRef,
            createdByRef: d.createdByRef,
            alertOid: alert.oid
          })),
          skipDuplicates: true
        });
      }

      return alert;
    });

    return await this.getLimitAlertById({ instance: d.instance, limitAlertId: alert.id });
  }

  async getLimitAlertById(d: { instance: Pick<Instance, 'oid'>; limitAlertId: string }) {
    let alert = await db.limitAlert.findFirst({
      where: { id: d.limitAlertId, instanceOid: d.instance.oid },
      include: limitAlertInclude
    });
    if (!alert) throw new ServiceError(notFoundError('limit_alert', d.limitAlertId));

    return alert;
  }

  async listLimitAlerts(d: {
    instance: Pick<Instance, 'oid'>;
    limitIds?: string[];
    tokenIds?: string[];
    consumerRefs?: string[];
    enabled?: boolean;
    memberRefs?: string[];
    ids?: string[];
  }) {
    let where: Prisma.LimitAlertWhereInput = {
      instanceOid: d.instance.oid,
      enabled: d.enabled,
      id: d.ids?.length ? { in: d.ids } : undefined,
      limit:
        d.limitIds?.length || d.tokenIds?.length || d.consumerRefs?.length
          ? {
              id: d.limitIds?.length ? { in: d.limitIds } : undefined,
              ruleset:
                d.tokenIds?.length || d.consumerRefs?.length
                  ? {
                      ownerToken: d.tokenIds?.length ? { id: { in: d.tokenIds } } : undefined,
                      ownerConsumer: d.consumerRefs?.length
                        ? { ref: { in: d.consumerRefs } }
                        : undefined
                    }
                  : undefined
            }
          : undefined,
      OR: d.memberRefs?.length
        ? [
            { recipients: { some: { memberRef: { in: d.memberRefs } } } },
            { instance: { alertRecipients: { some: { memberRef: { in: d.memberRefs } } } } }
          ]
        : undefined
    };

    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.limitAlert.findMany({ ...opts, where, include: limitAlertInclude })
      )
    );
  }

  async updateLimitAlert(d: {
    instance: Instance;
    alert: LimitAlert;
    input: { name?: string | null; thresholds?: number[]; enabled?: boolean };
  }) {
    let thresholds = d.input.thresholds && normalizeThresholds(d.input.thresholds);

    let changesEvaluation =
      (thresholds && thresholds.join() != d.alert.thresholds.join()) ||
      (d.input.enabled !== undefined && d.input.enabled != d.alert.enabled);

    await db.limitAlert.update({
      where: { oid: d.alert.oid },
      data: {
        name: d.input.name,
        thresholds,
        enabled: d.input.enabled,
        nextEvaluateAt: changesEvaluation ? null : undefined
      }
    });

    return await this.getLimitAlertById({ instance: d.instance, limitAlertId: d.alert.id });
  }

  async deleteLimitAlert(d: { instance: Instance; alert: LimitAlert }) {
    let alert = await this.getLimitAlertById({
      instance: d.instance,
      limitAlertId: d.alert.id
    });

    await db.limitAlert.delete({ where: { oid: d.alert.oid } });

    return alert;
  }
}

// Mirrors the limit list: alerts on token and consumer limits stay out of the default list.
export let limitAlertService = Service.create(
  'limitAlertService',
  () => new LimitAlertServiceImpl()
).build();
