import { createQueue } from '@lowerdeck/queue';
import { db } from '@mtsrc/slates-hub-db/db';
import { env } from '@mtsrc/slates-hub-env/env';

export let TRIGGER_WEBHOOK_UNREGISTER_MAX_ATTEMPTS = 10;

export let triggerWebhookUnregisterQueue = createQueue<{
  triggerWebhookTargetId: string;
  triggerRegistrationId?: string;
}>({
  name: 'shub/trg/whk/unregister/1',
  redisUrl: env.service.REDIS_URL,
  jobOpts: { attempts: TRIGGER_WEBHOOK_UNREGISTER_MAX_ATTEMPTS, removeOnFail: true },
  workerOpts: { concurrency: 5, limiter: { max: 10, duration: 1000 } }
});

// Callers must keep their own links until this succeeds so a retry still finds the targets.
export let scheduleOrphanedTargetCleanup = async (d: {
  targetOids: bigint[];
  triggerRegistrationId?: string;
}) => {
  if (d.targetOids.length === 0) return;

  let stillLinked = new Set(
    (
      await db.triggerRegistrationWebhook.findMany({
        where: {
          triggerWebhookTargetOid: { in: d.targetOids },
          triggerRegistrationInstance: { triggerRegistration: { status: 'active' } }
        },
        select: { triggerWebhookTargetOid: true }
      })
    ).map(w => w.triggerWebhookTargetOid)
  );

  let cleanableStatuses = ['creating', 'active', 'failed', 'deleting'] as const;
  let orphanedTargets = await db.triggerWebhookTarget.findMany({
    where: {
      oid: { in: d.targetOids.filter(oid => !stillLinked.has(oid)) },
      status: { in: [...cleanableStatuses] }
    },
    select: { oid: true, id: true }
  });
  if (orphanedTargets.length === 0) return;

  // Unlocked; the status filter guards against concurrent deletion.
  await db.triggerWebhookTarget.updateMany({
    where: {
      oid: { in: orphanedTargets.map(t => t.oid) },
      status: { in: [...cleanableStatuses] }
    },
    data: { status: 'deleting' }
  });

  await triggerWebhookUnregisterQueue.addManyWithOps(
    orphanedTargets.map(target => ({
      data: {
        triggerWebhookTargetId: target.id,
        triggerRegistrationId: d.triggerRegistrationId
      },
      opts: { id: target.id }
    }))
  );
};
