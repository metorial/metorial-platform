import { db, getId } from '@mtsrc/ai-gateway-db';
import { limitOwnerInclude, limitUsageService } from '@mtsrc/ai-gateway-module-limits';
import { nextEvaluationAt, pendingThresholds } from '../lib/thresholds';

let unreadableRetryMs = 5 * 60_000;
let archivedRetryMs = 24 * 60 * 60_000;

let minute = 60_000;

// Rounded so alerts evaluated together share one update.
let roundUpToMinute = (date: Date) => new Date(Math.ceil(date.getTime() / minute) * minute);

export let evaluateLimitAlerts = async (d: { alertOids: bigint[]; now?: Date }) => {
  let now = d.now ?? new Date();

  let alerts = await db.limitAlert.findMany({
    where: { oid: { in: d.alertOids }, enabled: true },
    include: {
      limit: { include: { ...limitOwnerInclude, instance: true } },
      instance: true
    }
  });

  let active = alerts.filter(alert => !alert.instance.archivedAt);
  let schedule = new Map<bigint, Date>(
    alerts
      .filter(alert => alert.instance.archivedAt)
      .map(alert => [alert.oid, new Date(now.getTime() + archivedRetryMs)])
  );

  let usage = await limitUsageService.readLimits({
    limits: active.map(alert => alert.limit),
    now
  });

  let measured = active.flatMap(alert => {
    let entry = usage.get(alert.limit.id);
    if (!entry || entry.used === null) {
      schedule.set(alert.oid, new Date(now.getTime() + unreadableRetryMs));
      return [];
    }

    return [{ alert, entry, used: entry.used }];
  });

  let fired = measured.length
    ? await db.limitAlertTrigger.findMany({
        where: {
          alertOid: { in: measured.map(m => m.alert.oid) },
          windowStart: {
            in: [...new Set(measured.map(m => m.entry.windowStart.getTime()))].map(
              t => new Date(t)
            )
          }
        },
        select: { alertOid: true, windowStart: true, threshold: true }
      })
    : [];

  let triggers = measured.flatMap(({ alert, entry, used }) => {
    let alreadyFired = fired
      .filter(
        trigger =>
          trigger.alertOid == alert.oid &&
          trigger.windowStart.getTime() == entry.windowStart.getTime()
      )
      .map(trigger => trigger.threshold);

    let pending = pendingThresholds({
      thresholds: alert.thresholds,
      used,
      amount: entry.amount,
      fired: alreadyFired
    });

    schedule.set(
      alert.oid,
      roundUpToMinute(
        nextEvaluationAt({
          now: now.getTime(),
          windowEnd: entry.resetsAt.getTime(),
          thresholds: alert.thresholds,
          fired: [...alreadyFired, ...pending.map(p => p.threshold)],
          used,
          amount: entry.amount
        })
      )
    );

    return pending.map(p => ({
      ...getId('limitAlertTrigger'),
      alertOid: alert.oid,
      metric: alert.limit.metric,
      windowStart: entry.windowStart,
      windowEnd: entry.resetsAt,
      threshold: p.threshold,
      used,
      amount: entry.amount,
      enforced: entry.mode == 'enforce',
      notified: p.notified
    }));
  });

  let created = triggers.length
    ? (await db.limitAlertTrigger.createMany({ data: triggers, skipDuplicates: true })).count
    : 0;

  let byTime = new Map<number, bigint[]>();
  for (let [oid, at] of schedule) {
    byTime.set(at.getTime(), [...(byTime.get(at.getTime()) ?? []), oid]);
  }

  for (let [time, oids] of byTime) {
    await db.limitAlert.updateMany({
      where: { oid: { in: oids } },
      data: { nextEvaluateAt: new Date(time) }
    });
  }

  return { created, evaluated: measured.length };
};
