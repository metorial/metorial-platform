import { createCron } from '@metorial/cron';
import { db } from '@metorial/db';
import { combineQueueProcessors, createQueue } from '@metorial/queue';
import { pushAuditLogs } from '../internal/auditProducer';
import { isTelemetryExportEnabled } from '../lib/client';

let scavengePageSize = 500;

export let pushAuditLogsQueue = createQueue<{ organizationOid: string }>({
  name: 'telemetry-export/audit/push',
  workerOpts: { concurrency: 10, limiter: { max: 50, duration: 1000 } }
});

export let enqueueAuditLogPush = async (organizationOids: bigint[]) => {
  if (!organizationOids.length) return;

  await pushAuditLogsQueue.addManyWithOps(
    organizationOids.map(oid => ({
      data: { organizationOid: oid.toString() },
      opts: { id: `audit-push-${oid}` }
    }))
  );
};

export let pushAuditLogsQueueProcessor = pushAuditLogsQueue.process(async data => {
  let result = await pushAuditLogs({ organizationOid: BigInt(data.organizationOid) });

  if (result == 'more') await pushAuditLogsQueue.add(data);
});

export let scavengeAuditLogCursorsQueue = createQueue<{ cursor?: string }>({
  name: 'telemetry-export/audit/scavenge',
  workerOpts: { concurrency: 1 }
});

export let scavengeAuditLogCursorsQueueProcessor = scavengeAuditLogCursorsQueue.process(
  async data => {
    let afterOid = data.cursor ? BigInt(data.cursor) : 0n;

    let rows = await db.$queryRaw<{ organizationOid: bigint }[]>`
      SELECT c."organizationOid"
      FROM "AuditLogExportCursor" c
      JOIN "Organization" o ON o.oid = c."organizationOid"
      WHERE c."organizationOid" > ${afterOid}
        AND c."revision" > c."processedRevision"
        AND o."status" = 'active'
        AND o."telemetryExportMode" = 'telemetry_export'
      ORDER BY c."organizationOid" ASC
      LIMIT ${scavengePageSize}
    `;
    if (!rows.length) return;

    await enqueueAuditLogPush(rows.map(row => row.organizationOid));

    if (rows.length == scavengePageSize) {
      await scavengeAuditLogCursorsQueue.add({
        cursor: rows[rows.length - 1]!.organizationOid.toString()
      });
    }
  }
);

export let scavengeAuditLogCursorsCron = createCron(
  { name: 'telemetry-export/audit/scavenge/cron', cron: '* * * * *' },
  async () => {
    if (!isTelemetryExportEnabled()) return;

    await scavengeAuditLogCursorsQueue.add({}, { id: 'telemetry-export-audit-scavenge' });
  }
);

export let auditProducerQueueProcessor = combineQueueProcessors([
  pushAuditLogsQueueProcessor,
  scavengeAuditLogCursorsQueueProcessor,
  scavengeAuditLogCursorsCron
]);
