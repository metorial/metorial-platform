import { createQueue } from '@lowerdeck/queue';
import { db } from '@mtsrc/slates-hub-db/db';
import { env } from '@mtsrc/slates-hub-env/env';
import { triggerWebhookUnregisterQueue } from '@mtsrc/slates-hub-module-tenants/webhookCleanup';
import { TRIGGER_DELIVERY_CONFIG_MISSING } from '../../internal/triggerDeliveryConfigServiceInternal';
import { triggerRegistrationInstanceSetupQueue } from '../registration/setup';
import { triggerWebhookRegisterQueue } from './webhookRegister';
import { callbacksEnabledTenantWhere } from '../../lib/tenantCallbacks';

let batchSize = 100;

export let triggerWebhookRegistrationRematchQueue = createQueue<{
  webhookRegistrationId: string;
  cursor?: string;
}>({
  name: 'shub/trg/whk/rematch/1',
  redisUrl: env.service.REDIS_URL,
  workerOpts: { concurrency: 1 }
});

// Otherwise registrations that failed for lack of a config retry only on rediscovery.
// Configs match by group key, so targets of every group version are included.
let retryFailedTargets = async (d: {
  slateOid: bigint;
  triggerGroupKey: string;
  tenantOid: bigint | undefined;
  cursor: string | undefined;
}) => {
  let targets = await db.triggerWebhookTarget.findMany({
    where: {
      id: d.cursor ? { gt: d.cursor } : undefined,
      status: 'failed',
      tenantOid: d.tenantOid,
      tenant: callbacksEnabledTenantWhere,
      triggerGroup: { slateOid: d.slateOid, key: d.triggerGroupKey }
    },
    orderBy: { id: 'asc' },
    take: batchSize,
    select: { id: true, oid: true }
  });
  if (targets.length === 0) return targets;

  let targetOids = targets.map(target => target.oid);
  await db.triggerWebhookTarget.updateMany({
    where: { oid: { in: targetOids }, status: 'failed' },
    data: {
      status: 'creating',
      webhookRegistrationOid: null,
      registeredByTriggerRegistrationOid: null,
      unregistrationStarted: false
    }
  });
  // A retry that still finds no config for its OAuth app records the failure again.
  await db.triggerRegistrationInstanceError.deleteMany({
    where: {
      triggerWebhookTargetOid: { in: targetOids },
      code: TRIGGER_DELIVERY_CONFIG_MISSING
    }
  });

  let links = await db.triggerRegistrationWebhook.findMany({
    where: {
      triggerWebhookTargetOid: { in: targetOids },
      triggerRegistrationInstance: { triggerRegistration: { status: 'active' } }
    },
    select: {
      triggerWebhookTargetOid: true,
      triggerRegistrationInstance: { select: { id: true } }
    }
  });
  let targetIds = new Map(targets.map(target => [target.oid, target.id]));
  await triggerWebhookRegisterQueue.addManyWithOps(
    links.map(link => {
      let targetId = targetIds.get(link.triggerWebhookTargetOid!)!;
      let instanceId = link.triggerRegistrationInstance.id;
      return {
        data: { triggerWebhookTargetId: targetId, triggerRegistrationInstanceId: instanceId },
        opts: { id: `${targetId}:${instanceId}` }
      };
    })
  );

  return targets;
};

// Registrations on a removed config are unregistered; those in use re-register or record the gap.
let releaseConfigTargets = async (d: { configId: string; cursor: string | undefined }) => {
  let targets = await db.triggerWebhookTarget.findMany({
    where: {
      id: d.cursor ? { gt: d.cursor } : undefined,
      status: 'active',
      unregistrationStarted: false,
      webhookRegistration: { deliveryRoutes: { some: { bindingId: d.configId } } }
    },
    orderBy: { id: 'asc' },
    take: batchSize,
    select: { id: true, oid: true }
  });
  if (targets.length === 0) return targets;

  // Unlocked; the status filter guards concurrent removal. The flag makes unregister drop in-use targets.
  await db.triggerWebhookTarget.updateMany({
    where: {
      oid: { in: targets.map(target => target.oid) },
      status: 'active',
      unregistrationStarted: false
    },
    data: { status: 'deleting', unregistrationStarted: true }
  });
  await triggerWebhookUnregisterQueue.addManyWithOps(
    targets.map(target => ({
      data: { triggerWebhookTargetId: target.id },
      opts: { id: target.id }
    }))
  );

  return targets;
};

export let triggerWebhookRegistrationRematchQueueProcessor =
  triggerWebhookRegistrationRematchQueue.process(async data => {
    let registration = await db.slateWebhookRegistration.findUnique({
      where: { id: data.webhookRegistrationId },
      select: {
        id: true,
        type: true,
        status: true,
        owner: true,
        tenantOid: true,
        slateOid: true,
        triggerGroupOid: true,
        triggerGroup: { select: { key: true } }
      }
    });
    if (!registration) return;
    if (registration.owner === 'tenant' && !registration.tenantOid) return;

    // A tenant-owned registration can only ever match that tenant's instances. A global
    // registration is a candidate for every tenant's instances, so it must rematch across all of them.
    let tenantFilter =
      registration.owner === 'tenant' ? { tenantOid: registration.tenantOid! } : undefined;

    let continueAfter = async (rows: { id: string }[]) => {
      if (rows.length < batchSize) return;
      await triggerWebhookRegistrationRematchQueue.add({
        webhookRegistrationId: data.webhookRegistrationId,
        cursor: rows[rows.length - 1]!.id
      });
    };

    if (registration.type === 'delivery_config') {
      if (registration.status === 'deleted') {
        await continueAfter(
          await releaseConfigTargets({ configId: registration.id, cursor: data.cursor })
        );
      } else if (registration.status === 'active') {
        await continueAfter(
          await retryFailedTargets({
            slateOid: registration.slateOid,
            triggerGroupKey: registration.triggerGroup.key,
            tenantOid: tenantFilter?.tenantOid,
            cursor: data.cursor
          })
        );
      }
      return;
    }

    let instances = await db.triggerRegistrationInstance.findMany({
      where: {
        triggerRegistration: tenantFilter,

        // Same trigger group means we don't match polling or auto webhook
        // instances - so we don't need to worry about handling those here.
        triggerGroupOid: registration.triggerGroupOid,

        webhooks: { none: {} },
        id: data.cursor ? { gt: data.cursor } : undefined
      },
      orderBy: { id: 'asc' },
      take: batchSize,
      select: { id: true }
    });
    if (instances.length === 0) return;

    await triggerRegistrationInstanceSetupQueue.addManyWithOps(
      instances.map(instance => ({
        data: { triggerRegistrationInstanceId: instance.id },
        opts: { id: instance.id }
      }))
    );

    await continueAfter(instances);
  });
