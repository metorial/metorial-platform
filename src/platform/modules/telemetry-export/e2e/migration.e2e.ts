import {
  eventually,
  eventuallyAudited,
  eventuallyWithCron,
  uniqueId,
  useOrganization
} from '@metorial/e2e';
import { triggerCron } from '@metorial/cron';
import { db, loadOrganizationFixture, type OrganizationFixture } from '@metorial/e2e/db';
import { auditLogStreamService } from '@metorial/module-audit-log-stream';
import { describe, expect, it } from 'vitest';
import { telemetryExportDestinationService, telemetryExportMigrationService } from '../src';
import { pushAuditLogs } from '../src/internal/auditProducer';
import { isEligibleForMigration } from '../src/queues/migration';
import {
  exportCursor,
  findAuditLog,
  recordAuditedAction,
  setTelemetryExportMode,
  useDatadogReceiver
} from './_fixtures';

let createLegacyStream = async (fixture: OrganizationFixture) => {
  let apiKey = uniqueId('dd-legacy');

  let stream = await auditLogStreamService.createAuditLogStream({
    organization: fixture.organization,
    auditScope: fixture.auditScope,
    input: { provider: 'datadog', providerData: { apiKey, site: 'datadoghq.com' } }
  });

  return { stream, apiKey };
};

let migrationCron = { trigger: () => triggerCron('telemetry-export/migrate/cron') };

let reload = async (fixture: OrganizationFixture) => ({
  ...fixture,
  organization: await db.organization.findUniqueOrThrow({
    where: { oid: fixture.organization.oid }
  })
});

describe('module-telemetry-export migration', () => {
  describe('migrating an organization with legacy streams', () => {
    let org = useOrganization();
    let receiver = useDatadogReceiver();

    it('hands legacy streams over, exports from there on, and can be demoted', async () => {
      let fixture = await setTelemetryExportMode(
        await loadOrganizationFixture(org.ids),
        'legacy'
      );
      let { stream, apiKey } = await createLegacyStream(fixture);

      let result = await telemetryExportMigrationService.migrate({
        organization: fixture.organization
      });
      expect(result).toMatchObject({ status: 'migrated', auditLogStreamIds: [stream.id] });
      if (result.status != 'migrated') throw new Error('Expected the migration to run');
      expect(result.destinationIds).toHaveLength(1);

      let migrated = await reload(fixture);
      expect(migrated.organization.telemetryExportMode).toBe('telemetry_export');
      expect(migrated.organization.telemetryExportModeChangedAt).toBeTruthy();
      expect(
        (await db.auditLogStream.findUniqueOrThrow({ where: { id: stream.id } })).migratedAt
      ).toBeTruthy();
      expect(await exportCursor(fixture)).toBeTruthy();

      let destination = await telemetryExportDestinationService.getDestination({
        organization: migrated.organization,
        destinationId: result.destinationIds[0]!
      });
      expect(destination).toMatchObject({
        provider: 'datadog',
        name: 'Datadog (datadoghq.com)',
        status: 'active',
        config: { site: 'datadoghq.com' },
        sourceKinds: ['audit_logs'],
        legacyAuditLogStreamId: stream.id
      });
      expect(JSON.stringify(destination)).not.toContain(apiKey);

      let exported = await recordAuditedAction(org);

      await eventually(
        async () => {
          await pushAuditLogs({ organizationOid: fixture.organization.oid });
          expect(receiver.auditLogIds(apiKey)).toContain(exported.id);
        },
        { timeoutMs: 60_000, intervalMs: 500 }
      );

      expect(
        await telemetryExportMigrationService.migrate({ organization: migrated.organization })
      ).toEqual({ status: 'blocked', reason: 'already_migrated' });

      let demoted = await telemetryExportMigrationService.demote({
        organization: migrated.organization
      });
      expect(demoted.telemetryExportMode).toBe('legacy');
      expect(
        (await db.auditLogStream.findUniqueOrThrow({ where: { id: stream.id } })).migratedAt
      ).toBeNull();
      expect(await pushAuditLogs({ organizationOid: fixture.organization.oid })).toBe(
        'skipped'
      );
    }, 240_000);
  });

  describe('migration reconciler', () => {
    let org = useOrganization();

    it('migrates flagged organizations and audits it as the system', async () => {
      let fixture = await setTelemetryExportMode(
        await loadOrganizationFixture(org.ids),
        'legacy'
      );
      let { stream } = await createLegacyStream(fixture);

      await eventuallyWithCron(
        migrationCron,
        async () => {
          expect((await reload(fixture)).organization.telemetryExportMode).toBe(
            'telemetry_export'
          );
        },
        { timeoutMs: 120_000, intervalMs: 500 }
      );

      let migration = await eventuallyAudited(() =>
        findAuditLog(org.ids.organizationId, 'telemetry_export', 'migrate')
      );
      expect(migration).toMatchObject({
        actor: { type: 'system', id: 'data_export_migration' },
        payload: { auditLogStreamIds: [stream.id] }
      });
      expect(
        (await db.auditLogStream.findUniqueOrThrow({ where: { id: stream.id } })).migratedAt
      ).toBeTruthy();
    }, 300_000);
  });

  describe('migrating again after a demotion', () => {
    let org = useOrganization();
    let receiver = useDatadogReceiver();

    it('reuses imported destinations and preserves the export cursor', async () => {
      let fixture = await setTelemetryExportMode(
        await loadOrganizationFixture(org.ids),
        'legacy'
      );
      let { stream, apiKey } = await createLegacyStream(fixture);

      let first = await telemetryExportMigrationService.migrate({
        organization: fixture.organization
      });
      let exported = await recordAuditedAction(org);
      await eventually(
        async () => {
          await pushAuditLogs({ organizationOid: fixture.organization.oid });
          expect(receiver.auditLogIds(apiKey)).toContain(exported.id);
        },
        { timeoutMs: 60_000, intervalMs: 500 }
      );

      let before = (await exportCursor(fixture))?.lastAuditLogOid;
      expect(before).toBeGreaterThan(0n);
      await db.auditLogStream.update({
        where: { oid: stream.oid },
        data: { lastAuditLogOid: 0n, isPausedDueToError: true }
      });

      await telemetryExportMigrationService.demote({ organization: fixture.organization });
      let second = await telemetryExportMigrationService.migrate({
        organization: (await reload(fixture)).organization
      });

      expect(first.status).toBe('migrated');
      expect(second).toEqual(first);
      expect((await exportCursor(fixture))?.lastAuditLogOid).toBeGreaterThanOrEqual(before!);

      let destinations = await telemetryExportDestinationService.listDestinations({
        organization: (await reload(fixture)).organization
      });
      expect(
        destinations.filter(destination => destination.legacyAuditLogStreamId == stream.id)
      ).toHaveLength(1);
    }, 240_000);
  });

  describe('eligibility', () => {
    let org = useOrganization();

    it('moves organizations without legacy streams and follows the flag otherwise', async () => {
      let fixture = await loadOrganizationFixture(org.ids);
      expect(await isEligibleForMigration(fixture.organization.oid)).toBe(false);

      let legacy = await setTelemetryExportMode(fixture, 'legacy');
      expect(await isEligibleForMigration(legacy.organization.oid)).toBe(true);

      await createLegacyStream(legacy);
      expect(await isEligibleForMigration(legacy.organization.oid)).toBe(true);

      await db.organization.update({
        where: { oid: legacy.organization.oid },
        data: { status: 'deleted' }
      });
      expect(await isEligibleForMigration(legacy.organization.oid)).toBe(false);

      await db.organization.update({
        where: { oid: legacy.organization.oid },
        data: { status: 'active' }
      });
    });

    it('does not migrate inactive organizations', async () => {
      let fixture = await setTelemetryExportMode(
        await loadOrganizationFixture(org.ids),
        'legacy'
      );
      await db.organization.update({
        where: { oid: fixture.organization.oid },
        data: { status: 'deleted' }
      });

      try {
        expect(
          await telemetryExportMigrationService.migrate({ organization: fixture.organization })
        ).toEqual({ status: 'blocked', reason: 'organization_inactive' });
      } finally {
        await db.organization.update({
          where: { oid: fixture.organization.oid },
          data: { status: 'active' }
        });
      }
    });
  });
});
