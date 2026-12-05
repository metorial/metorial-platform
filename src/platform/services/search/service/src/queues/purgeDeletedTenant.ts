import { hourlyPacedDelay } from '@lowerdeck/queue';
import {
  createPhasedJob,
  type PhasedJobPhase,
  RETENTION_BATCH_SIZE,
  retentionPhaseBatch
} from '@lowerdeck/retention-runner';
import type { Index, Record, Tenant } from '../../prisma/generated/client';
import { defaultBackend } from '../backends';
import { db } from '../db';
import { env } from '../env';

type RecordWithIndex = Record & { index: Index };

let groupByIndex = (records: RecordWithIndex[]) => {
  let groups = new Map<bigint, { index: Index; records: RecordWithIndex[] }>();

  for (let record of records) {
    let group = groups.get(record.indexOid) ?? { index: record.index, records: [] };
    group.records.push(record);
    groups.set(record.indexOid, group);
  }

  return [...groups.values()];
};

let removeTenantFromRecords = async (tenant: Tenant, records: RecordWithIndex[]) => {
  let narrowed = records.map(record => ({
    ...record,
    tenantOids: record.tenantOids.filter(oid => oid !== tenant.oid)
  }));
  let orphaned = narrowed.filter(record => record.tenantOids.length === 0);
  let shared = narrowed.filter(record => record.tenantOids.length > 0);

  for (let group of groupByIndex(orphaned)) {
    await defaultBackend.deleteRecordsByDocumentId(
      group.index,
      group.records.map(record => record.documentId)
    );
  }

  for (let group of groupByIndex(shared)) {
    await defaultBackend.indexRecords(group.index, group.records);
  }

  if (orphaned.length) {
    await db.record.deleteMany({
      where: { oid: { in: orphaned.map(record => record.oid) } }
    });
  }

  for (let record of shared) {
    await db.record.update({
      where: { oid: record.oid },
      data: { tenantOids: record.tenantOids }
    });
  }
};

let purgeTenantRecords = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.record.findMany({
        where: { tenantOids: { has: tenant.oid } },
        include: { index: true },
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records => removeTenantFromRecords(tenant, records)
  });

export let purgeDeletedTenantPhases: PhasedJobPhase<Tenant>[] = [
  { name: 'records', run: purgeTenantRecords }
];

export let markTenantPurged = async (tenant: Tenant) => {
  await db.tenant.update({
    where: { oid: tenant.oid },
    data: { purgedAt: new Date() }
  });
};

export let purgeDeletedTenantJob = createPhasedJob<Tenant>({
  name: 'voy/tenant/purge',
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

export let purgeDeletedTenantProcessor = purgeDeletedTenantJob.processor;
