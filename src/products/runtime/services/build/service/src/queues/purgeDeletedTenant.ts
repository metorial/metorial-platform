import {
  combineQueueProcessors,
  createObjectDeleteQueue,
  hourlyPacedDelay
} from '@lowerdeck/queue';
import {
  createPhasedJob,
  type PhasedJobPhase,
  RETENTION_BATCH_SIZE,
  retentionPhaseBatch
} from '@lowerdeck/retention-runner';
import type { Tenant } from '../../prisma/generated/client';
import { db } from '../db';
import { env } from '../env';
import { storage } from '../storage';
import { deleteWorkflowQueue } from './deleteWorkflow';

let selectOids = { oid: true } as const;

let oidsOf = (records: { oid: bigint }[]) => records.map(record => record.oid);

let groupKeysByBucket = (objects: { bucket: string; key: string }[]) => {
  let byBucket = new Map<string, string[]>();
  for (let object of objects) {
    byBucket.set(object.bucket, [...(byBucket.get(object.bucket) ?? []), object.key]);
  }

  return byBucket;
};

export let tenantObjectDeleteQueue = createObjectDeleteQueue({
  name: 'forge/tenant/purge/objects',
  redisUrl: env.service.REDIS_URL,
  deleteObject: (bucket, key) => storage.deleteObject(bucket, key)
});

let enqueueObjectDeletes = async (objects: { bucket: string; key: string }[]) => {
  for (let [bucket, keys] of groupKeysByBucket(objects)) {
    await tenantObjectDeleteQueue.enqueue(bucket, keys);
  }
};

// The regular workflow delete marks each workflow deleted and starts its run and artifact
// cleanup; the phases after it sweep whatever that pipeline has not removed yet.
let deleteTenantWorkflows = async (tenant: Tenant, cursor?: string) => {
  let workflows = await db.workflow.findMany({
    where: {
      tenantOid: tenant.oid,
      status: 'active',
      id: cursor ? { gt: cursor } : undefined
    },
    orderBy: { id: 'asc' },
    select: { id: true },
    take: RETENTION_BATCH_SIZE
  });

  await deleteWorkflowQueue.addManyWithOps(
    workflows.map(workflow => ({
      data: { workflowId: workflow.id },
      opts: { id: `tenant-purge:${workflow.id}` }
    }))
  );

  return {
    hasMore: workflows.length === RETENTION_BATCH_SIZE,
    cursor: workflows[workflows.length - 1]?.id
  };
};

let deleteTenantArtifacts = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.workflowArtifact.findMany({
        where: { workflow: { tenantOid: tenant.oid } },
        select: { oid: true, bucket: true, storageKey: true },
        take: RETENTION_BATCH_SIZE
      }),
    beforeDelete: records =>
      enqueueObjectDeletes(
        records.map(record => ({ bucket: record.bucket, key: record.storageKey }))
      ),
    deleteMany: async records => {
      let oids = oidsOf(records);

      await db.workflowVersionStep.updateMany({
        where: { artifactToDownloadOid: { in: oids } },
        data: { artifactToDownloadOid: null }
      });
      await db.workflowArtifact.deleteMany({ where: { oid: { in: oids } } });
    }
  });

let deleteTenantRuns = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.workflowRun.findMany({
        where: { workflow: { tenantOid: tenant.oid } },
        select: {
          oid: true,
          steps: { select: { outputBucket: true, outputStorageKey: true } }
        },
        take: RETENTION_BATCH_SIZE
      }),
    beforeDelete: records =>
      enqueueObjectDeletes(
        records.flatMap(record =>
          record.steps.flatMap(step =>
            step.outputBucket && step.outputStorageKey
              ? [{ bucket: step.outputBucket, key: step.outputStorageKey }]
              : []
          )
        )
      ),
    deleteMany: records =>
      db.workflowRun.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteTenantWorkflowRows = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.workflow.findMany({
        where: { tenantOid: tenant.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: async records => {
      let oids = oidsOf(records);

      await db.workflow.updateMany({
        where: { oid: { in: oids } },
        data: { currentVersionOid: null }
      });
      await db.workflow.deleteMany({ where: { oid: { in: oids } } });
    }
  });

export let purgeDeletedTenantPhases: PhasedJobPhase<Tenant>[] = [
  { name: 'workflows', run: deleteTenantWorkflows },
  { name: 'artifacts', run: deleteTenantArtifacts },
  { name: 'runs', run: deleteTenantRuns },
  { name: 'workflowRows', run: deleteTenantWorkflowRows }
];

export let markTenantPurged = async (tenant: Tenant) => {
  await db.tenant.update({
    where: { oid: tenant.oid },
    data: { name: tenant.id, purgedAt: new Date() }
  });
};

export let purgeDeletedTenantJob = createPhasedJob<Tenant>({
  name: 'forge/tenant/purge',
  redisUrl: env.service.REDIS_URL,

  getSubject: async tenantId => {
    let tenant = await db.tenant.findUnique({ where: { id: tenantId } });
    if (tenant?.status !== 'deleted' || tenant.purgedAt) return null;

    return tenant;
  },

  phases: purgeDeletedTenantPhases,
  onComplete: markTenantPurged,

  workerOpts: { concurrency: 2, limiter: { max: 10, duration: 1000 } },
  nextPageDelay: hourlyPacedDelay
});

export let purgeDeletedTenantProcessors = combineQueueProcessors([
  purgeDeletedTenantJob.processor,
  tenantObjectDeleteQueue.processor
]);
