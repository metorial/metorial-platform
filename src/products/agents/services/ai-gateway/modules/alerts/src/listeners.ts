import { badRequestError, ServiceError } from '@lowerdeck/error';
import { getId, withTransaction, type Prisma } from '@mtsrc/ai-gateway-db';
import { Events, type LimitListOwner } from '@mtsrc/ai-gateway-events';

export let defaultAlertThresholds = [80, 100];

let ownerWhere = (owner: LimitListOwner): Prisma.SpendAlertWhereInput => {
  if (owner.scope == 'instance') return { scope: 'instance', instanceOid: owner.instanceOid };
  if (owner.scope == 'token') return { scope: 'token', tokenOid: owner.tokenOid };
  return { scope: 'consumer', consumerOid: owner.consumerOid };
};

Events.listen('access.consumers.deleted:after', async ({ consumerOids }) => {
  await withTransaction(async db => {
    await db.spendAlert.updateMany({
      where: { consumerOid: { in: consumerOids }, enabled: true },
      data: { enabled: false }
    });
  });
});

Events.listen('limits.list.changed:after', async ({ owner, previousLimits, limits }) => {
  await withTransaction(async db => {
    let alerts = await db.spendAlert.findMany({
      where: ownerWhere(owner),
      select: { oid: true, limitId: true }
    });

    let nextLimits = new Map(limits.map(limit => [limit.id, limit]));

    let retyped = alerts.find(alert => {
      let limit = nextLimits.get(alert.limitId);
      return limit && limit.metric != 'spend_usd';
    });
    if (retyped) {
      throw new ServiceError(
        badRequestError({
          message: `The limit ${retyped.limitId} has spend alerts. Remove them before changing its metric.`
        })
      );
    }

    let removed = alerts.filter(alert => !nextLimits.has(alert.limitId));
    if (removed.length) {
      await db.spendAlert.deleteMany({
        where: { oid: { in: removed.map(alert => alert.oid) } }
      });
    }

    if (owner.scope != 'instance') return;

    let firstSpendLimit = limits.find(limit => limit.metric == 'spend_usd');
    let hadSpendLimit = previousLimits.some(limit => limit.metric == 'spend_usd');
    if (!firstSpendLimit || hadSpendLimit) return;

    if (alerts.length > removed.length) return;

    await db.spendAlert.create({
      data: {
        ...getId('spendAlert'),
        scope: 'instance',
        limitId: firstSpendLimit.id,
        thresholds: defaultAlertThresholds,
        notifyAdmins: true,
        memberRefs: [],
        instanceOid: owner.instanceOid
      }
    });
  });
});
