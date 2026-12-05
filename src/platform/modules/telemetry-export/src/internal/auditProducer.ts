import { isServiceError } from '@lowerdeck/error';
import { db, type Organization, withTransaction } from '@metorial/db';
import { createLock } from '@metorial/lock';
import { auditLogService } from '@metorial/module-audit-log';
import { auditBatchIdempotencyKey, auditLogToExportRecord } from '../lib/auditRecord';
import { getTelemetryExport, type TelemetryExport } from '../lib/client';
import { usesTelemetryExport } from '../lib/mode';
import { upsertInstanceScope, upsertOrganizationScope } from '../lib/scope';

let pageSize = 500;
let maxPagesPerRun = 10;
let initialLookbackMs = 24 * 60 * 60 * 1000;
let scopeCacheTtlMs = 60 * 60 * 1000;

export type AuditProducerResult = 'disabled' | 'skipped' | 'idle' | 'more';

type LockedCursor = {
  lastAuditLogOid: bigint | null;
  revision: bigint;
  createdAt: Date;
};

let auditProducerLock = createLock({ name: 'telemetry-export/audit/producer' });

let syncedInstances = new Map<string, number>();

export let withAuditProducerLock = <T>(organizationOid: bigint, fn: () => Promise<T>) =>
  auditProducerLock.usingLock(organizationOid.toString(), fn, { durationMs: 120_000 });

// Every audit log insert takes this row lock before it allocates oids (see ingestPostgres),
// so whatever is visible while we hold it is a gap-free prefix in oid order.
let lockCursor = async (organizationOid: bigint) => {
  let [cursor] = await db.$queryRaw<LockedCursor[]>`
    SELECT "lastAuditLogOid", "revision", "createdAt"
    FROM "AuditLogExportCursor"
    WHERE "organizationOid" = ${organizationOid}
    FOR UPDATE
  `;

  return cursor ?? null;
};

let advanceCursor = async (d: { organizationOid: bigint; from: bigint | null; to: bigint }) =>
  await db.auditLogExportCursor.updateMany({
    where: { organizationOid: d.organizationOid, lastAuditLogOid: d.from },
    data: { lastAuditLogOid: d.to }
  });

let markProcessed = async (organizationOid: bigint, revision: bigint) =>
  await db.auditLogExportCursor.updateMany({
    where: { organizationOid, processedRevision: { lt: revision } },
    data: { processedRevision: revision }
  });

let hasSubscribers = async (telemetryExport: TelemetryExport, organization: Organization) => {
  let getSource = () =>
    telemetryExport.source.get({ organizationId: organization.id, kind: 'audit_logs' });
  let source;
  try {
    source = await getSource();
  } catch (error) {
    if (
      !isServiceError(error) ||
      error.data.status != 404 ||
      error.data.entity != 'organization'
    ) {
      throw error;
    }

    await upsertOrganizationScope({ telemetryExport, organization });
    source = await getSource();
  }

  return source.status == 'active' && source.destinationIds.length > 0;
};

// Without anyone subscribed there is nothing to export: jump past what exists so that a source
// activated later starts with new audit logs, as a new destination target does.
let skipToHead = async (organizationOid: bigint) =>
  await withTransaction(async () => {
    let cursor = await lockCursor(organizationOid);
    if (!cursor) return;

    let head = await db.auditLog.findFirst({
      where: {
        organizationOid,
        oid: cursor.lastAuditLogOid == null ? undefined : { gt: cursor.lastAuditLogOid }
      },
      orderBy: { oid: 'desc' },
      select: { oid: true }
    });

    if (head) {
      await advanceCursor({ organizationOid, from: cursor.lastAuditLogOid, to: head.oid });
    }

    await markProcessed(organizationOid, cursor.revision);
  });

let ensureInstanceScopes = async (d: {
  telemetryExport: TelemetryExport;
  organization: Organization;
  instances: NonNullable<
    Awaited<ReturnType<typeof auditLogService.listAuditLogsForExport>>[number]['instance']
  >[];
}) => {
  let now = Date.now();
  let exportable = new Set<string>();

  for (let instance of d.instances) {
    if (exportable.has(instance.id)) continue;
    if (instance.status != 'active' || instance.project.status != 'active') continue;

    if ((syncedInstances.get(instance.id) ?? 0) < now - scopeCacheTtlMs) {
      await upsertInstanceScope({
        telemetryExport: d.telemetryExport,
        organization: d.organization,
        project: instance.project,
        instance
      });
      syncedInstances.set(instance.id, now);
    }

    exportable.add(instance.id);
  }

  return exportable;
};

let pushPage = async (d: {
  telemetryExport: TelemetryExport;
  organization: Organization;
}): Promise<'idle' | 'more'> => {
  let page = await withTransaction(async () => {
    let cursor = await lockCursor(d.organization.oid);
    if (!cursor) return null;

    let rows = await auditLogService.listAuditLogsForExport({
      organizationOid: d.organization.oid,
      recordedAtGte:
        cursor.lastAuditLogOid == null
          ? new Date(cursor.createdAt.getTime() - initialLookbackMs)
          : new Date(0),
      afterOid: cursor.lastAuditLogOid,
      limit: pageSize
    });

    return { cursor, rows };
  });
  if (!page) return 'idle';

  let { cursor, rows } = page;

  if (!rows.length) {
    await markProcessed(d.organization.oid, cursor.revision);
    return 'idle';
  }

  let exportableInstances = await ensureInstanceScopes({
    telemetryExport: d.telemetryExport,
    organization: d.organization,
    instances: rows.flatMap(row => (row.instance ? [row.instance] : []))
  });

  let records = rows.map(row => {
    let exportable = !!row.instance && exportableInstances.has(row.instance.id);
    let record = auditLogToExportRecord({
      auditLog: row.auditLog,
      auditLogOid: row.oid,
      projectId: exportable ? row.instance!.project.id : undefined
    });

    return exportable ? record : { ...record, instanceId: undefined };
  });

  let firstOid = rows[0]!.oid;
  let lastOid = rows[rows.length - 1]!.oid;

  // `no_subscribers` still advances the cursor: nobody wanted these records when they happened.
  await d.telemetryExport.ingest.push({
    organizationId: d.organization.id,
    source: 'audit_logs',
    idempotencyKey: auditBatchIdempotencyKey(firstOid, lastOid),
    records
  });

  await advanceCursor({
    organizationOid: d.organization.oid,
    from: cursor.lastAuditLogOid,
    to: lastOid
  });

  if (rows.length < pageSize) {
    await markProcessed(d.organization.oid, cursor.revision);
    return 'idle';
  }

  return 'more';
};

export let pushAuditLogs = async (d: {
  organizationOid: bigint;
}): Promise<AuditProducerResult> => {
  let telemetryExport = getTelemetryExport();
  if (!telemetryExport) return 'disabled';

  return await withAuditProducerLock(d.organizationOid, async () => {
    let organization = await db.organization.findUnique({ where: { oid: d.organizationOid } });
    if (
      !organization ||
      organization.status != 'active' ||
      !usesTelemetryExport(organization)
    ) {
      return 'skipped';
    }

    if (!(await hasSubscribers(telemetryExport, organization))) {
      await skipToHead(organization.oid);
      return 'idle';
    }

    for (let pageIndex = 0; pageIndex < maxPagesPerRun; pageIndex++) {
      let result = await pushPage({ telemetryExport, organization });
      if (result == 'idle') return 'idle';
    }

    return 'more';
  });
};
