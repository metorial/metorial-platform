import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import { db, type Instance, type Prisma } from '@mtsrc/ai-gateway-db';
import { limitDisplayInclude } from './limitAlert';

export let limitAlertTriggerInclude = { alert: true } as const;

export let pendingTriggerInclude = {
  alert: {
    include: {
      limit: { include: limitDisplayInclude },
      recipients: { select: { memberRef: true } },
      instance: {
        include: {
          organization: true,
          project: true,
          alertRecipients: { select: { memberRef: true } }
        }
      }
    }
  }
} as const;

class LimitAlertTriggerServiceImpl {
  async listLimitAlertTriggers(d: {
    instance: Pick<Instance, 'oid'>;
    ids?: string[];
    alertIds?: string[];
    delivered?: boolean;
    from?: Date;
    to?: Date;
  }) {
    let where: Prisma.LimitAlertTriggerWhereInput = {
      id: d.ids?.length ? { in: d.ids } : undefined,
      alert: {
        instanceOid: d.instance.oid,
        id: d.alertIds?.length ? { in: d.alertIds } : undefined
      },
      notified: d.delivered === undefined ? undefined : true,
      deliveredAt: d.delivered === undefined ? undefined : d.delivered ? { not: null } : null,
      createdAt: d.from || d.to ? { gte: d.from, lte: d.to } : undefined
    };

    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.limitAlertTrigger.findMany({
            ...opts,
            where,
            include: limitAlertTriggerInclude
          })
      )
    );
  }

  async listPending(d: { limit: number }) {
    return await db.limitAlertTrigger.findMany({
      where: { notified: true, deliveredAt: null },
      orderBy: { oid: 'asc' },
      take: d.limit,
      include: pendingTriggerInclude
    });
  }

  async markDelivered(d: { triggerIds: string[]; error?: string; recipientCount?: number }) {
    let result = await db.limitAlertTrigger.updateMany({
      where: { id: { in: d.triggerIds }, deliveredAt: null },
      data: {
        deliveredAt: new Date(),
        deliveryError: d.error ?? null,
        recipientCount: d.recipientCount
      }
    });

    return { updated: result.count };
  }
}

export let limitAlertTriggerService = Service.create(
  'limitAlertTriggerService',
  () => new LimitAlertTriggerServiceImpl()
).build();
