import {
  combineQueueProcessors,
  createObjectDeleteQueue,
  hourlyPacedDelay,
  QueueRetryError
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
import { forge } from '../forge';
import { providers } from '../providers';
import { storage } from '../storage';

let PROVIDER_DELETE_BATCH_SIZE = 50;

let selectOids = { oid: true } as const;

let oidsOf = (records: { oid: bigint }[]) => records.map(record => record.oid);

export let tenantObjectDeleteQueue = createObjectDeleteQueue({
  name: 'fbay/tenant/purge/objects',
  redisUrl: env.service.REDIS_URL,
  deleteObject: (bucket, key) => storage.deleteObject(bucket, key)
});

let deleteTenantProviderResources = async (tenant: Tenant, cursor?: string) => {
  let versions = await db.functionVersion.findMany({
    where: {
      function: { tenantOid: tenant.oid },
      id: cursor ? { gt: cursor } : undefined
    },
    include: { runtime: { select: { providerOid: true } } },
    orderBy: { id: 'asc' },
    take: PROVIDER_DELETE_BATCH_SIZE
  });

  for (let version of versions) {
    let provider = providers.find(p => p.provider.oid === version.runtime.providerOid);
    if (!provider) continue;

    await provider.deleteFunctionVersion({ functionVersion: version });
  }

  return {
    hasMore: versions.length === PROVIDER_DELETE_BATCH_SIZE,
    cursor: versions[versions.length - 1]?.id
  };
};

// Function Bay is the only writer of its Forge tenant (same identifier), so it goes with it.
let deleteTenantForgeTenant = async (tenant: Tenant) => {
  let result = await forge.tenant.delete({ tenantId: tenant.identifier });
  if (result.status !== 'deleted') throw new QueueRetryError();

  return { hasMore: false };
};

let deleteTenantEnclaveOverrideDeployments = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.enclaveFunctionOverrideDeployment.findMany({
        where: {
          OR: [
            { enclave: { tenantOid: tenant.oid } },
            { sourceFunction: { tenantOid: tenant.oid } },
            { overrideFunction: { tenantOid: tenant.oid } }
          ]
        },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      db.enclaveFunctionOverrideDeployment.deleteMany({
        where: { oid: { in: oidsOf(records) } }
      })
  });

let deleteTenantEnclaveOverrides = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.enclaveFunctionOverride.findMany({
        where: {
          OR: [
            { enclave: { tenantOid: tenant.oid } },
            { sourceFunction: { tenantOid: tenant.oid } },
            { overrideFunction: { tenantOid: tenant.oid } }
          ]
        },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: async records => {
      let oids = oidsOf(records);

      await db.enclaveFunctionOverrideDeployment.deleteMany({
        where: { enclaveFunctionOverrideOid: { in: oids } }
      });
      await db.enclaveFunctionOverride.deleteMany({ where: { oid: { in: oids } } });
    }
  });

let deleteTenantEnclaveFunctions = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.enclaveFunction.findMany({
        where: {
          OR: [{ enclave: { tenantOid: tenant.oid } }, { function: { tenantOid: tenant.oid } }]
        },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      db.enclaveFunction.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteTenantEnclaves = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.enclave.findMany({
        where: { tenantOid: tenant.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records => db.enclave.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteTenantDeploymentSteps = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.functionDeploymentStep.findMany({
        where: { functionDeployment: { function: { tenantOid: tenant.oid } } },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      db.functionDeploymentStep.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteTenantDeployments = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.functionDeployment.findMany({
        where: { function: { tenantOid: tenant.oid } },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      db.functionDeployment.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteTenantVersions = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.functionVersion.findMany({
        where: { function: { tenantOid: tenant.oid } },
        select: { oid: true, id: true },
        take: RETENTION_BATCH_SIZE
      }),
    // Local and Knative deployments copy the bundle to a per-version key.
    beforeDelete: records =>
      tenantObjectDeleteQueue.enqueue(
        env.storage.BUNDLE_BUCKET_NAME,
        records.flatMap(record => [
          `local/provider/${record.id}.zip`,
          `knative/sources/${record.id}.zip`
        ])
      ),
    deleteMany: async records => {
      let oids = oidsOf(records);

      await db.function.updateMany({
        where: { currentVersionOid: { in: oids } },
        data: { currentVersionOid: null }
      });
      await db.functionVersion.updateMany({
        where: { cloneOfFunctionVersionOid: { in: oids } },
        data: { cloneOfFunctionVersionOid: null }
      });
      await db.functionVersion.deleteMany({ where: { oid: { in: oids } } });
    }
  });

let deleteTenantBundles = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.functionBundle.findMany({
        where: { function: { tenantOid: tenant.oid } },
        select: { oid: true, bucket: true, storageKey: true },
        take: RETENTION_BATCH_SIZE
      }),
    beforeDelete: async records => {
      let keysByBucket = new Map<string, string[]>();
      for (let record of records) {
        if (!record.bucket || !record.storageKey) continue;
        keysByBucket.set(record.bucket, [
          ...(keysByBucket.get(record.bucket) ?? []),
          record.storageKey
        ]);
      }

      for (let [bucket, keys] of keysByBucket) {
        await tenantObjectDeleteQueue.enqueue(bucket, keys);
      }
    },
    deleteMany: records =>
      db.functionBundle.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteTenantFunctions = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.function.findMany({
        where: { tenantOid: tenant.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: async records => {
      let oids = oidsOf(records);

      await db.function.updateMany({
        where: { cloneOfFunctionOid: { in: oids } },
        data: { cloneOfFunctionOid: null }
      });
      await db.function.deleteMany({ where: { oid: { in: oids } } });
    }
  });

let deleteTenantRuntimeForgeWorkflows = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.runtimeForgeWorkflow.findMany({
        where: { tenantOid: tenant.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      db.runtimeForgeWorkflow.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

export let purgeDeletedTenantPhases: PhasedJobPhase<Tenant>[] = [
  { name: 'providerResources', run: deleteTenantProviderResources },
  { name: 'forgeTenant', run: deleteTenantForgeTenant },
  { name: 'enclaveOverrideDeployments', run: deleteTenantEnclaveOverrideDeployments },
  { name: 'enclaveOverrides', run: deleteTenantEnclaveOverrides },
  { name: 'enclaveFunctions', run: deleteTenantEnclaveFunctions },
  { name: 'enclaves', run: deleteTenantEnclaves },
  { name: 'deploymentSteps', run: deleteTenantDeploymentSteps },
  { name: 'deployments', run: deleteTenantDeployments },
  { name: 'versions', run: deleteTenantVersions },
  { name: 'bundles', run: deleteTenantBundles },
  { name: 'functions', run: deleteTenantFunctions },
  { name: 'runtimeForgeWorkflows', run: deleteTenantRuntimeForgeWorkflows }
];

export let markTenantPurged = async (tenant: Tenant) => {
  await db.tenant.update({
    where: { oid: tenant.oid },
    data: { name: tenant.id, purgedAt: new Date() }
  });
};

export let purgeDeletedTenantJob = createPhasedJob<Tenant>({
  name: 'fbay/tenant/purge',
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
