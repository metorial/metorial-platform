import { hourlyPacedDelay } from '@lowerdeck/queue';
import {
  createPhasedJob,
  type PhasedJobPhase,
  RETENTION_BATCH_SIZE,
  retentionPhaseBatch
} from '@lowerdeck/retention-runner';
import type { Tenant } from '../../prisma/generated/client';
import { db, withTransaction } from '../db';
import { env } from '../env';

let selectOids = { oid: true } as const;

let oidsOf = (records: { oid: bigint }[]) => records.map(record => record.oid);

let deleteTenantSecretUses = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.secretUse.findMany({
        where: { tenantOid: tenant.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records => db.secretUse.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteTenantSecretVersions = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.secretVersion.findMany({
        where: { tenantOid: tenant.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      withTransaction(async db => {
        let oids = oidsOf(records);

        await db.secret.updateMany({
          where: { currentVersionOid: { in: oids } },
          data: { currentVersionOid: null }
        });
        await db.secretVersion.deleteMany({ where: { oid: { in: oids } } });
      })
  });

let deleteTenantSecrets = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.secret.findMany({
        where: { tenantOid: tenant.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      withTransaction(async db => {
        let oids = oidsOf(records);

        await db.secretUse.deleteMany({ where: { secretOid: { in: oids } } });
        await db.secret.updateMany({
          where: { oid: { in: oids } },
          data: { currentVersionOid: null }
        });
        await db.secretVersion.deleteMany({ where: { secretOid: { in: oids } } });
        await db.secret.deleteMany({ where: { oid: { in: oids } } });
      })
  });

let deleteTenantKeys = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.key.findMany({
        where: { tenantOid: tenant.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records => db.key.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteTenantKeyErrors = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.keyError.findMany({
        where: {
          OR: [{ tenantOid: tenant.oid }, { keyProvider: { tenantOid: tenant.oid } }]
        },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records => db.keyError.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteTenantKeyProviders = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.keyProvider.findMany({
        where: { tenantOid: tenant.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      withTransaction(async db => {
        let oids = oidsOf(records);

        await db.tenant.updateMany({
          where: { defaultKeyProviderOid: { in: oids } },
          data: { defaultKeyProviderOid: null }
        });
        await db.keyProvider.deleteMany({ where: { oid: { in: oids } } });
      })
  });

export let purgeDeletedTenantPhases: PhasedJobPhase<Tenant>[] = [
  { name: 'secretUses', run: deleteTenantSecretUses },
  { name: 'secretVersions', run: deleteTenantSecretVersions },
  { name: 'secrets', run: deleteTenantSecrets },
  { name: 'keys', run: deleteTenantKeys },
  { name: 'keyErrors', run: deleteTenantKeyErrors },
  { name: 'keyProviders', run: deleteTenantKeyProviders }
];

export let markTenantPurged = async (tenant: Tenant) => {
  await db.tenant.update({
    where: { oid: tenant.oid },
    data: {
      name: tenant.id,
      keyReuseTimeSeconds: null,
      defaultKeyProviderOid: null,
      purgedAt: new Date()
    }
  });
};

export let purgeDeletedTenantJob = createPhasedJob<Tenant>({
  name: 'neb/tenant/purge',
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

export let purgeDeletedTenantProcessors = purgeDeletedTenantJob.processor;
