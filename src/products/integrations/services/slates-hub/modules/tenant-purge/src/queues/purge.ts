import { combineQueueProcessors, createObjectDeleteQueue } from '@lowerdeck/queue';
import {
  createPhasedJob,
  type PhasedJobPhase,
  RETENTION_BATCH_SIZE,
  retentionPhaseBatch
} from '@lowerdeck/retention-runner';
import type { Tenant } from '@mtsrc/slates-hub-db/client';
import { db } from '@mtsrc/slates-hub-db/db';
import { env } from '@mtsrc/slates-hub-env/env';
import { slateAttachmentCleanupSingleQueue } from '@mtsrc/slates-hub-module-invocations/attachmentCleanup';
import { scheduleOrphanedTargetCleanup } from '@mtsrc/slates-hub-module-triggers/orphanedTargets';
import { invocationsBucketRecord, storage } from '@mtsrc/slates-hub-storage/storage';

let MAX_WEBHOOK_TARGET_POLLS = 600;

let selectOids = { oid: true } as const;

let oidsOf = (records: { oid: bigint }[]) => records.map(record => record.oid);

let compact = (keys: (string | null | undefined)[]) =>
  keys.filter((key): key is string => typeof key === 'string' && key.length > 0);

let purgeByOid = (d: {
  find: () => Promise<{ oid: bigint }[]>;
  remove: (oids: bigint[]) => Promise<unknown>;
}) =>
  retentionPhaseBatch({
    findMany: d.find,
    deleteMany: records => d.remove(oidsOf(records))
  });

let enqueueInvocationObjects = (keys: string[]) =>
  tenantPurgeObjectQueue.enqueue(invocationsBucketRecord.bucket, keys);

let registrationOfTenant = (tenant: Tenant) => ({
  triggerRegistrationInstance: { triggerRegistration: { tenantOid: tenant.oid } }
});

let tenantInvocationWhere = (tenant: Tenant) => ({
  OR: [
    { deployment: { slate: { registry: { tenantOid: tenant.oid } } } },
    { slateSessionToolCalls: { some: { session: { tenantOid: tenant.oid } } } },
    { slatePublicToolCalls: { some: { tenantOid: tenant.oid } } },
    { slateAuthConfigEvents: { some: { config: { tenantOid: tenant.oid } } } },
    { slateInstanceOAuthSetupEvents: { some: { setup: { tenantOid: tenant.oid } } } },
    { slateErrors: { some: { tenantOid: tenant.oid } } },
    {
      triggerPollingRuns: {
        some: {
          schedule: registrationOfTenant(tenant)
        }
      }
    },
    { triggerEventInvocations: { some: { triggerEvent: registrationOfTenant(tenant) } } },
    {
      slateWebhookEventInvocations: {
        some: { webhookEvent: { webhookRegistration: { tenantOid: tenant.oid } } }
      }
    },
    {
      triggerWebhookTargetRegistrationAttempts: {
        some: { triggerWebhookTarget: { tenantOid: tenant.oid } }
      }
    },
    { triggerWebhookRenewalResults: { some: { target: { tenantOid: tenant.oid } } } }
  ]
});

let stopTriggers = async (tenant: Tenant) => {
  await db.triggerRegistration.updateMany({
    where: { tenantOid: tenant.oid, status: 'active' },
    data: { status: 'deleted' }
  });

  await db.triggerRegistrationSchedule.updateMany({
    where: { ...registrationOfTenant(tenant), isDisabled: false },
    data: { isDisabled: true }
  });

  await db.triggerRegistrationGateway.updateMany({
    where: { ...registrationOfTenant(tenant), isDisabled: false },
    data: { isDisabled: true }
  });

  return { hasMore: false };
};

// Provider hooks are removed by the regular unregister queue, which still needs the
// registrations, auth configs and secrets, so every later phase waits for it.
let unregisterWebhookTargets = async (tenant: Tenant, cursor?: string) => {
  let polls = Number(cursor ?? 0);

  let targets = await db.triggerWebhookTarget.findMany({
    where: { tenantOid: tenant.oid, status: { not: 'deleted' } },
    select: selectOids,
    take: RETENTION_BATCH_SIZE
  });
  if (targets.length === 0 || polls >= MAX_WEBHOOK_TARGET_POLLS) return { hasMore: false };

  await scheduleOrphanedTargetCleanup({ targetOids: oidsOf(targets) });

  return { hasMore: true, cursor: String(polls + 1) };
};

let deleteInvocations = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.slateInvocation.findMany({
        where: tenantInvocationWhere(tenant),
        select: { oid: true, id: true },
        take: RETENTION_BATCH_SIZE
      }),
    beforeDelete: async records => {
      let invocationOid = { in: oidsOf(records) };

      let uploads = await db.slateAttachmentUpload.findMany({
        where: { invocationOid },
        select: { storageBucket: true, storageKey: true }
      });
      for (let [bucket, keys] of Object.entries(groupKeysByBucket(uploads))) {
        await tenantPurgeObjectQueue.enqueue(bucket, keys);
      }

      await db.slateAttachmentUpload.deleteMany({ where: { invocationOid } });
      await db.slateInvocationAttachment.deleteMany({ where: { invocationOid } });
      await db.triggerEventInvocation.deleteMany({ where: { invocationOid } });
      await db.triggerPollingRun.deleteMany({ where: { invocationOid } });
      await db.triggerWebhookRenewalResult.deleteMany({ where: { invocationOid } });
      await db.triggerWebhookTargetRegistrationAttempt.deleteMany({
        where: { invocationOid }
      });
      await db.slateWebhookEventInvocation.deleteMany({ where: { invocationOid } });
    },
    deleteMany: async records => {
      await db.slateInvocation.deleteMany({ where: { oid: { in: oidsOf(records) } } });

      await enqueueInvocationObjects(records.map(record => `invocations/${record.id}/logs`));
    }
  });

let groupKeysByBucket = (
  records: { storageBucket: string | null; storageKey: string | null }[]
) => {
  let byBucket: Record<string, string[]> = {};

  for (let record of records) {
    if (!record.storageBucket || !record.storageKey) continue;
    (byBucket[record.storageBucket] ??= []).push(record.storageKey);
  }

  return byBucket;
};

let deleteTriggerEvents = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.triggerEvent.findMany({
        where: registrationOfTenant(tenant),
        select: { oid: true, payloadStorageKey: true },
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: async records => {
      await db.triggerEvent.deleteMany({ where: { oid: { in: oidsOf(records) } } });

      await enqueueInvocationObjects(compact(records.map(record => record.payloadStorageKey)));
    }
  });

let deleteTriggerRawEvents = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.triggerRawEvent.findMany({
        where: registrationOfTenant(tenant),
        select: { oid: true, payloadStorageKey: true },
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: async records => {
      await db.triggerRawEvent.deleteMany({ where: { oid: { in: oidsOf(records) } } });

      await enqueueInvocationObjects(compact(records.map(record => record.payloadStorageKey)));
    }
  });

let deleteWebhookEvents = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.slateWebhookEvent.findMany({
        where: { webhookRegistration: { tenantOid: tenant.oid } },
        select: { oid: true, requestStorageKey: true },
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: async records => {
      await db.slateWebhookEvent.deleteMany({ where: { oid: { in: oidsOf(records) } } });

      await enqueueInvocationObjects(compact(records.map(record => record.requestStorageKey)));
    }
  });

let deleteWebhookRenewalResults = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.triggerWebhookRenewalResult.findMany({
        where: { target: { tenantOid: tenant.oid } },
        select: { operationId: true },
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      db.triggerWebhookRenewalResult.deleteMany({
        where: { operationId: { in: records.map(record => record.operationId) } }
      })
  });

let deleteAttachments = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.slateAttachment.findMany({
        where: { tenantOid: tenant.oid },
        select: {
          oid: true,
          id: true,
          digest: true,
          storageBucket: true,
          storageKey: true
        },
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: async records => {
      let oids = oidsOf(records);

      await db.slateInvocationAttachment.deleteMany({
        where: { attachmentsOid: { in: oids } }
      });
      await db.slateAttachment.deleteMany({ where: { oid: { in: oids } } });

      let selfStored = records.filter(record => record.digest === null);
      for (let [bucket, keys] of Object.entries(groupKeysByBucket(selfStored))) {
        await tenantPurgeObjectQueue.enqueue(bucket, keys);
      }

      // The blob is shared by digest; the cleanup job removes it once nothing references it.
      await slateAttachmentCleanupSingleQueue.addMany(
        records.flatMap(record =>
          record.digest
            ? [{ attachmentId: record.id, digest: Buffer.from(record.digest).toString('hex') }]
            : []
        )
      );
    }
  });

let byTenant = (
  name: string,
  d: {
    find: (tenant: Tenant) => Promise<{ oid: bigint }[]>;
    remove: (oids: bigint[]) => Promise<unknown>;
  }
): PhasedJobPhase<Tenant> => ({
  name,
  run: tenant => purgeByOid({ find: () => d.find(tenant), remove: d.remove })
});

let page = { select: selectOids, take: RETENTION_BATCH_SIZE };

export let tenantPurgePhases: PhasedJobPhase<Tenant>[] = [
  { name: 'stopTriggers', run: stopTriggers },
  { name: 'unregisterWebhookTargets', run: unregisterWebhookTargets },
  { name: 'invocations', run: deleteInvocations },
  { name: 'triggerEvents', run: deleteTriggerEvents },
  { name: 'triggerRawEvents', run: deleteTriggerRawEvents },
  { name: 'webhookEvents', run: deleteWebhookEvents },

  byTenant('callbackInstances', {
    find: tenant =>
      db.callbackInstance.findMany({ where: { tenantOid: tenant.oid }, ...page }),
    remove: oids => db.callbackInstance.deleteMany({ where: { oid: { in: oids } } })
  }),

  byTenant('callbacks', {
    find: tenant => db.callback.findMany({ where: { tenantOid: tenant.oid }, ...page }),
    remove: oids => db.callback.deleteMany({ where: { oid: { in: oids } } })
  }),

  { name: 'webhookRenewalResults', run: deleteWebhookRenewalResults },

  byTenant('triggerRegistrations', {
    find: tenant =>
      db.triggerRegistration.findMany({ where: { tenantOid: tenant.oid }, ...page }),
    remove: oids => db.triggerRegistration.deleteMany({ where: { oid: { in: oids } } })
  }),

  byTenant('triggerWebhookTargets', {
    find: tenant =>
      db.triggerWebhookTarget.findMany({ where: { tenantOid: tenant.oid }, ...page }),
    remove: oids => db.triggerWebhookTarget.deleteMany({ where: { oid: { in: oids } } })
  }),

  byTenant('webhookRegistrations', {
    find: tenant =>
      db.slateWebhookRegistration.findMany({ where: { tenantOid: tenant.oid }, ...page }),
    remove: oids => db.slateWebhookRegistration.deleteMany({ where: { oid: { in: oids } } })
  }),

  byTenant('routingMatcherEvaluations', {
    find: tenant =>
      db.triggerRoutingMatcherEvaluation.findMany({
        where: { tenantOid: tenant.oid },
        ...page
      }),
    remove: oids =>
      db.triggerRoutingMatcherEvaluation.deleteMany({ where: { oid: { in: oids } } })
  }),

  byTenant('routingDrops', {
    find: tenant =>
      db.triggerRoutingDrop.findMany({ where: { tenantOid: tenant.oid }, ...page }),
    remove: oids => db.triggerRoutingDrop.deleteMany({ where: { oid: { in: oids } } })
  }),

  byTenant('routingMatchers', {
    find: tenant =>
      db.triggerRoutingMatcher.findMany({ where: { tenantOid: tenant.oid }, ...page }),
    remove: oids => db.triggerRoutingMatcher.deleteMany({ where: { oid: { in: oids } } })
  }),

  byTenant('sessions', {
    find: tenant => db.slateSession.findMany({ where: { tenantOid: tenant.oid }, ...page }),
    remove: oids => db.slateSession.deleteMany({ where: { oid: { in: oids } } })
  }),

  byTenant('publicToolCalls', {
    find: tenant =>
      db.slatePublicToolCall.findMany({ where: { tenantOid: tenant.oid }, ...page }),
    remove: oids => db.slatePublicToolCall.deleteMany({ where: { oid: { in: oids } } })
  }),

  byTenant('errors', {
    find: tenant => db.slateError.findMany({ where: { tenantOid: tenant.oid }, ...page }),
    remove: oids => db.slateError.deleteMany({ where: { oid: { in: oids } } })
  }),

  { name: 'attachments', run: deleteAttachments },

  byTenant('instanceEvents', {
    find: tenant =>
      db.slateInstanceEvent.findMany({ where: { tenantOid: tenant.oid }, ...page }),
    remove: oids => db.slateInstanceEvent.deleteMany({ where: { oid: { in: oids } } })
  }),

  byTenant('oauthSetups', {
    find: tenant =>
      db.slateInstanceOAuthSetup.findMany({ where: { tenantOid: tenant.oid }, ...page }),
    remove: oids => db.slateInstanceOAuthSetup.deleteMany({ where: { oid: { in: oids } } })
  }),

  byTenant('authConfigUsages', {
    find: tenant =>
      db.slateAuthConfigUsedForInstance.findMany({
        where: { config: { tenantOid: tenant.oid } },
        ...page
      }),
    remove: oids =>
      db.slateAuthConfigUsedForInstance.deleteMany({ where: { oid: { in: oids } } })
  }),

  byTenant('authConfigs', {
    find: tenant => db.slateAuthConfig.findMany({ where: { tenantOid: tenant.oid }, ...page }),
    remove: oids => db.slateAuthConfig.deleteMany({ where: { oid: { in: oids } } })
  }),

  byTenant('instances', {
    find: tenant => db.slateInstance.findMany({ where: { tenantOid: tenant.oid }, ...page }),
    remove: oids => db.slateInstance.deleteMany({ where: { oid: { in: oids } } })
  }),

  byTenant('instanceConfigs', {
    find: tenant =>
      db.slateInstanceConfig.findMany({ where: { tenantOid: tenant.oid }, ...page }),
    remove: oids => db.slateInstanceConfig.deleteMany({ where: { oid: { in: oids } } })
  }),

  byTenant('instanceConfigurations', {
    find: tenant =>
      db.slateInstanceConfiguration.findMany({ where: { tenantOid: tenant.oid }, ...page }),
    remove: oids => db.slateInstanceConfiguration.deleteMany({ where: { oid: { in: oids } } })
  }),

  byTenant('oauthCredentials', {
    find: tenant =>
      db.slateOAuthCredentials.findMany({ where: { tenantOid: tenant.oid }, ...page }),
    remove: oids => db.slateOAuthCredentials.deleteMany({ where: { oid: { in: oids } } })
  }),

  // Nebula-delegated ciphertext lives in the shared secret-store tenant, purged last by the
  // orchestrator.
  byTenant('secrets', {
    find: tenant =>
      db.secret.findMany({
        where: { tenantOid: tenant.oid, oauthCredentialsTemplates: { none: {} } },
        ...page
      }),
    remove: oids => db.secret.deleteMany({ where: { oid: { in: oids } } })
  })
];

export let markTenantPurged = async (tenant: Tenant) => {
  await db.tenant.update({
    where: { oid: tenant.oid },
    data: { name: tenant.id, purgedAt: new Date() }
  });
};

export let tenantPurgeObjectQueue = createObjectDeleteQueue({
  name: 'shub/tenant/purge/object',
  redisUrl: env.service.REDIS_URL,
  deleteObject: (bucket, key) => storage.deleteObject(bucket, key)
});

export let tenantPurgeJob = createPhasedJob<Tenant>({
  name: 'shub/tenant/purge',
  redisUrl: env.service.REDIS_URL,

  getSubject: async tenantId => {
    let tenant = await db.tenant.findUnique({ where: { id: tenantId } });
    if (tenant?.status !== 'deleted' || tenant.purgedAt) return null;

    return tenant;
  },

  phases: tenantPurgePhases,
  onComplete: markTenantPurged,

  workerOpts: { concurrency: 2, limiter: { max: 10, duration: 1000 } }
});

export let tenantPurgeProcessors = combineQueueProcessors([
  tenantPurgeJob.processor,
  tenantPurgeObjectQueue.processor
]);
