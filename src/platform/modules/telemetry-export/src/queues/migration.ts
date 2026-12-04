import { createCron } from '@metorial/cron';
import { db } from '@metorial/db';
import { flagService } from '@metorial/module-flags';
import { combineQueueProcessors, createQueue, hourlyPacedDelay } from '@metorial/queue';
import { migrateOrganization } from '../internal/migration';
import { isTelemetryExportEnabled } from '../lib/client';

let pageSize = 500;

// Organizations without any legacy stream left have nothing to hand over, so they move without
// waiting for the flag.
export let isEligibleForMigration = async (organizationOid: bigint) => {
  let organization = await db.organization.findUnique({ where: { oid: organizationOid } });
  if (!organization || organization.status != 'active') return false;
  if (organization.telemetryExportMode != 'legacy') return false;

  let streamCount = await db.auditLogStream.count({ where: { organizationOid } });
  if (streamCount == 0) return true;

  return await flagService.isFlagEnabledForScope({
    organization,
    flag: 'telemetry-export-migrate'
  });
};

export let migrateCron = createCron(
  { name: 'telemetry-export/migrate/cron', cron: '*/15 * * * *', startupJitterMs: 60_000 },
  async () => {
    if (!isTelemetryExportEnabled()) return;

    await migrateManyQueue.add({}, { id: 'telemetry-export-migrate-many' });
  }
);

export let migrateManyQueue = createQueue<{ cursor?: string }>({
  name: 'telemetry-export/migrate/many',
  workerOpts: { concurrency: 1 }
});

export let migrateManyQueueProcessor = migrateManyQueue.process(async data => {
  let organizations = await db.organization.findMany({
    where: {
      telemetryExportMode: 'legacy',
      status: 'active',
      oid: data.cursor ? { gt: BigInt(data.cursor) } : undefined
    },
    orderBy: { oid: 'asc' },
    take: pageSize,
    select: { oid: true }
  });
  if (!organizations.length) return;

  let eligible = [];
  for (let organization of organizations) {
    if (await isEligibleForMigration(organization.oid)) eligible.push(organization.oid);
  }

  await migrateSingleQueue.addManyWithOps(
    eligible.map(oid => ({
      data: { organizationOid: oid.toString() },
      opts: { id: `telemetry-export-migrate-${oid}` }
    }))
  );

  if (organizations.length == pageSize) {
    await migrateManyQueue.add(
      { cursor: organizations[organizations.length - 1]!.oid.toString() },
      hourlyPacedDelay()
    );
  }
});

export let migrateSingleQueue = createQueue<{ organizationOid: string }>({
  name: 'telemetry-export/migrate/single',
  workerOpts: { concurrency: 2, limiter: { max: 5, duration: 1000 } }
});

export let migrateSingleQueueProcessor = migrateSingleQueue.process(async data => {
  let organizationOid = BigInt(data.organizationOid);
  if (!(await isEligibleForMigration(organizationOid))) return;

  await migrateOrganization({ organizationOid });
});

export let migrationQueueProcessor = combineQueueProcessors([
  migrateCron,
  migrateManyQueueProcessor,
  migrateSingleQueueProcessor
]);
