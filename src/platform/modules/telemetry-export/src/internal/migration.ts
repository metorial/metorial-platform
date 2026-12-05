import {
  addAfterTransactionHook,
  db,
  type AuditLogStream,
  withTransaction
} from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import {
  decryptAuditLogStreamProviderData,
  markAuditLogOrganizationDirty,
  syncAuditLogStreamLock
} from '@metorial/module-audit-log-stream';
import { getTelemetryExport, type TelemetryExport } from '../lib/client';
import { getTelemetryExportMode } from '../lib/mode';
import { upsertOrganizationScope } from '../lib/scope';
import { enqueueAuditLogPush } from '../queues/auditProducer';
import { withAuditProducerLock } from './auditProducer';

export type MigrationResult =
  | { status: 'migrated'; auditLogStreamIds: string[]; destinationIds: string[] }
  | {
      status: 'blocked';
      reason: 'telemetry_export_disabled' | 'organization_inactive' | 'already_migrated';
    };

let startOfUtcDay = (date: Date) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

let destinationName = (stream: AuditLogStream, config: Record<string, unknown>): string => {
  if (stream.provider == 'datadog') return `Datadog (${config.site})`;

  try {
    return `Splunk (${new URL(String(config.endpoint)).host})`;
  } catch {
    return 'Splunk';
  }
};

// The legacy stream would next send the audit log after this oid, so the migrated target skips
// everything up to it. A stream that never delivered starts at the UTC day it was created, as the
// legacy sync does.
let legacyStartAfterOid = async (stream: AuditLogStream) => {
  if (stream.lastAuditLogOid != null) return stream.lastAuditLogOid;

  let first = await db.auditLog.findFirst({
    where: {
      organizationOid: stream.organizationOid,
      recordedAt: { gte: startOfUtcDay(stream.createdAt) }
    },
    orderBy: { oid: 'asc' },
    select: { oid: true }
  });
  if (first) return first.oid - 1n;

  let head = await db.auditLog.findFirst({
    where: { organizationOid: stream.organizationOid },
    orderBy: { oid: 'desc' },
    select: { oid: true }
  });

  return head?.oid ?? null;
};

let stopLegacyDelivery = async (streams: AuditLogStream[]) => {
  let streamIds = streams.map(stream => stream.id);
  if (!streamIds.length) return;

  // Legacy sync checks migratedAt under the same per-stream lock, so once this returns no legacy
  // batch is in flight and none will start.
  await syncAuditLogStreamLock.usingLock(streamIds, async () => {
    await db.auditLogStream.updateMany({
      where: { id: { in: streamIds }, migratedAt: null },
      data: { migratedAt: new Date() }
    });
  });
};

let importStreams = async (d: {
  telemetryExport: TelemetryExport;
  organization: { id: string; name: string };
  streams: AuditLogStream[];
}) => {
  if (!d.streams.length) return { cursorStart: null, destinations: [] };

  let entries = await Promise.all(
    d.streams.map(async stream => {
      let config = (await decryptAuditLogStreamProviderData({
        streamId: stream.id,
        provider: stream.provider,
        encryptedProviderData: stream.encryptedProviderData
      })) as Record<string, unknown>;
      let startAfterOid = await legacyStartAfterOid(stream);

      return {
        startAfterOid,
        input: {
          legacyAuditLogStreamId: stream.id,
          provider: stream.provider,
          name: destinationName(stream, config),
          config,
          enabled: stream.status == 'active',
          isPausedDueToError: stream.isPausedDueToError,
          errorMessage: stream.errorMessage,
          skipThroughSourceKey: startAfterOid?.toString() ?? null
        }
      };
    })
  );

  await upsertOrganizationScope({
    telemetryExport: d.telemetryExport,
    organization: d.organization
  });

  let result = await d.telemetryExport.migration.importLegacyAuditLogStreams({
    organizationId: d.organization.id,
    streams: entries.map(entry => entry.input)
  });

  let startOids = entries.flatMap(entry =>
    entry.startAfterOid == null ? [] : [entry.startAfterOid]
  );
  let cursorStart = startOids.length
    ? startOids.reduce((min, oid) => (oid < min ? oid : min))
    : null;

  return { cursorStart, destinations: result.destinations };
};

export let migrateOrganization = async (d: {
  organizationOid: bigint;
}): Promise<MigrationResult> => {
  let telemetryExport = getTelemetryExport();
  if (!telemetryExport) return { status: 'blocked', reason: 'telemetry_export_disabled' };

  return await withAuditProducerLock(d.organizationOid, async () => {
    let organization = await db.organization.findUnique({ where: { oid: d.organizationOid } });
    if (!organization || organization.status != 'active') {
      return { status: 'blocked', reason: 'organization_inactive' } as const;
    }
    if (getTelemetryExportMode(organization) == 'telemetry_export') {
      return { status: 'blocked', reason: 'already_migrated' } as const;
    }

    let streams = await db.auditLogStream.findMany({
      where: { organizationOid: organization.oid },
      orderBy: { oid: 'asc' }
    });

    await stopLegacyDelivery(streams);

    // Every step up to here is safe to repeat: streams stay migrated, imports are keyed by the
    // legacy stream id, and the organization only flips once its destinations exist.
    let stoppedStreams = await db.auditLogStream.findMany({
      where: { organizationOid: organization.oid },
      orderBy: { oid: 'asc' }
    });
    let imported = await importStreams({
      telemetryExport,
      organization,
      streams: stoppedStreams
    });

    let auditLogStreamIds = stoppedStreams.map(stream => stream.id);
    let destinationIds = imported.destinations.map(destination => destination.destinationId);

    await withTransaction(async db => {
      await db.auditLogExportCursor.upsert({
        where: { organizationOid: organization.oid },
        create: {
          organizationOid: organization.oid,
          lastAuditLogOid: imported.cursorStart,
          revision: 1
        },
        update: { revision: { increment: 1 } }
      });

      if (imported.cursorStart != null) {
        await db.auditLogExportCursor.updateMany({
          where: {
            organizationOid: organization.oid,
            OR: [{ lastAuditLogOid: null }, { lastAuditLogOid: { lt: imported.cursorStart } }]
          },
          data: { lastAuditLogOid: imported.cursorStart }
        });
      }

      let migratedOrganization = await db.organization.update({
        where: { oid: organization.oid },
        data: {
          telemetryExportMode: 'telemetry_export',
          telemetryExportModeChangedAt: new Date()
        }
      });

      await addAfterTransactionHook(async () => {
        await enqueueAuditLogPush([organization.oid]);

        await Fabric.fire('organization.telemetry_export.migrated:after', {
          organization: migratedOrganization,
          auditLogStreamIds,
          destinationIds
        });
      });
    });

    return { status: 'migrated', auditLogStreamIds, destinationIds } as const;
  });
};

// Hands an organization back to its legacy streams. They resume from their own last position,
// so audit logs exported since the migration may be delivered again.
export let demoteOrganization = async (d: { organizationOid: bigint }) =>
  await withAuditProducerLock(d.organizationOid, async () => {
    let organization = await withTransaction(async db => {
      await db.auditLogStream.updateMany({
        where: { organizationOid: d.organizationOid },
        data: { migratedAt: null }
      });

      return await db.organization.update({
        where: { oid: d.organizationOid },
        data: { telemetryExportMode: 'legacy', telemetryExportModeChangedAt: new Date() }
      });
    });

    await markAuditLogOrganizationDirty(organization.oid);

    return organization;
  });
