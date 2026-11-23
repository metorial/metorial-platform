import { db, getId } from '@mtsrc/ai-gateway-db';
import { spendAlertService } from '../services/spendAlert';
import { pendingThresholds } from '../lib/thresholds';

export let evaluateInstanceAlerts = async (d: { instanceId: string; now?: Date }) => {
  let instance = await db.instance.findUnique({
    where: { id: d.instanceId },
    include: {
      project: true,
      spendAlerts: { where: { enabled: true }, include: { token: true, consumer: true } }
    }
  });
  if (!instance || instance.archivedAt || !instance.spendAlerts.length) return { created: 0 };

  let usage = await spendAlertService.getLimitUsage({
    instance,
    spendAlerts: instance.spendAlerts
  });

  let measured = instance.spendAlerts.flatMap(alert => {
    let entry = usage.get(alert.id);
    if (!entry || entry.metric != 'spend_usd' || entry.used === null) return [];
    return [{ alert, entry, used: entry.used }];
  });
  if (!measured.length) return { created: 0 };

  let fired = await db.spendAlertTrigger.findMany({
    where: {
      alertOid: { in: measured.map(m => m.alert.oid) },
      windowStart: {
        in: [...new Set(measured.map(m => m.entry.windowStart.getTime()))].map(
          t => new Date(t)
        )
      }
    },
    select: { alertOid: true, windowStart: true, threshold: true }
  });

  let triggers = measured.flatMap(({ alert, entry, used }) =>
    pendingThresholds({
      thresholds: alert.thresholds,
      usedUsd: used,
      limitUsd: entry.amount,
      fired: fired
        .filter(
          trigger =>
            trigger.alertOid == alert.oid &&
            trigger.windowStart.getTime() == entry.windowStart.getTime()
        )
        .map(trigger => trigger.threshold)
    }).map(pending => ({
      ...getId('spendAlertTrigger'),
      alertOid: alert.oid,
      windowStart: entry.windowStart,
      windowEnd: entry.resetsAt,
      threshold: pending.threshold,
      usedUsd: used,
      limitUsd: entry.amount,
      enforced: entry.mode == 'enforce',
      notified: pending.notified
    }))
  );
  if (!triggers.length) return { created: 0 };

  let result = await db.spendAlertTrigger.createMany({ data: triggers, skipDuplicates: true });

  return { created: result.count };
};
