import { getLegacySystemActorIds } from '@metorial/audit-scope';
import { createCron } from '@metorial/cron';
import { db } from '@metorial/db';
import { combineQueueProcessors, createQueue, dailyPacedDelay } from '@metorial/queue';

export let AUDIT_LOG_SYSTEM_ACTOR_BACKFILL_BATCH_SIZE = 500;

export let systemActorBackfillCron = createCron(
  {
    name: 'audit/log/systemActorBackfill/cron',
    cron: '0 5 * * *'
  },
  async () => {
    await systemActorBackfillQueue.add({}, { id: 'audit-log-system-actor-backfill' });
  }
);

export let systemActorBackfillQueue = createQueue<{ cursor?: string }>({
  name: 'audit/log/systemActorBackfill',
  workerOpts: { concurrency: 1 }
});

export let systemActorBackfillQueueProcessor = systemActorBackfillQueue.process(async data => {
  let legacyIds = getLegacySystemActorIds();

  let logs = await db.auditLog.findMany({
    where: {
      actorType: 'system',
      actorId: { in: Object.keys(legacyIds) },
      oid: data.cursor ? { gt: BigInt(data.cursor) } : undefined
    },
    orderBy: { oid: 'asc' },
    take: AUDIT_LOG_SYSTEM_ACTOR_BACKFILL_BATCH_SIZE,
    select: { oid: true, actorId: true }
  });
  if (logs.length === 0) return;

  let oidsByKey = new Map<string, bigint[]>();
  for (let log of logs) {
    let key = legacyIds[log.actorId!]!;
    oidsByKey.set(key, [...(oidsByKey.get(key) ?? []), log.oid]);
  }

  for (let [key, oids] of oidsByKey) {
    await db.auditLog.updateMany({
      where: { oid: { in: oids }, actorType: 'system' },
      data: { actorId: key }
    });
  }

  if (logs.length === AUDIT_LOG_SYSTEM_ACTOR_BACKFILL_BATCH_SIZE) {
    await systemActorBackfillQueue.add(
      { cursor: logs[logs.length - 1]!.oid.toString() },
      dailyPacedDelay()
    );
  }
});

export let systemActorBackfillQueueProcessors = combineQueueProcessors([
  systemActorBackfillCron,
  systemActorBackfillQueueProcessor
]);
