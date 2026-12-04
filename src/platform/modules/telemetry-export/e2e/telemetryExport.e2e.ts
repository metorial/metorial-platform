import { eventually, expectServiceError, useOrganization } from '@metorial/e2e';
import { db, loadOrganizationFixture } from '@metorial/e2e/db';
import { describe, expect, it } from 'vitest';
import {
  getTelemetryExportMode,
  telemetryExportDestinationService,
  telemetryExportSourceService
} from '../src';
import { pushAuditLogs } from '../src/internal/auditProducer';
import {
  createSubscribedDestination,
  datadogConfig,
  exportCursor,
  recordAuditedAction,
  setTelemetryExportMode,
  useDatadogReceiver
} from './_fixtures';

describe('module-telemetry-export', () => {
  describe('mode and gating', () => {
    let org = useOrganization();
    let otherOrg = useOrganization();

    it('puts new organizations on data exports', async () => {
      let fixture = await loadOrganizationFixture(org.ids);

      expect(fixture.organization.telemetryExportMode).toBe('telemetry_export');
      expect(getTelemetryExportMode(fixture.organization)).toBe('telemetry_export');
    });

    it('refuses sources that are not available yet', async () => {
      let fixture = await loadOrganizationFixture(org.ids);

      await expectServiceError(
        telemetryExportSourceService.updateSource({
          organization: fixture.organization,
          auditScope: fixture.auditScope,
          kind: 'agent_tracking',
          input: { status: 'active' }
        }),
        'source_not_available'
      );
    });

    it('keeps destinations inside their organization', async () => {
      let fixture = await loadOrganizationFixture(org.ids);
      let otherFixture = await loadOrganizationFixture(otherOrg.ids);
      let { destination } = await createSubscribedDestination(fixture);
      let scope = { organization: otherFixture.organization, destinationId: destination.id };

      await expectServiceError(
        telemetryExportDestinationService.getDestination(scope),
        'not_found'
      );
      await expectServiceError(
        telemetryExportDestinationService.updateDestination({
          ...scope,
          auditScope: otherFixture.auditScope,
          input: { name: 'Taken' }
        }),
        'not_found'
      );
      await expectServiceError(
        telemetryExportDestinationService.deleteDestination({
          ...scope,
          auditScope: otherFixture.auditScope
        }),
        'not_found'
      );
      await expectServiceError(
        telemetryExportSourceService.updateSource({
          organization: otherFixture.organization,
          auditScope: otherFixture.auditScope,
          kind: 'audit_logs',
          input: { destinationIds: [destination.id] }
        }),
        'not_found'
      );
      expect(
        await telemetryExportDestinationService.listDestinations({
          organization: otherFixture.organization
        })
      ).toEqual([]);
    });
  });

  describe('legacy organizations', () => {
    let org = useOrganization();

    it('leaves organizations on legacy streams alone', async () => {
      let fixture = await setTelemetryExportMode(
        await loadOrganizationFixture(org.ids),
        'legacy'
      );

      expect(await pushAuditLogs({ organizationOid: fixture.organization.oid })).toBe(
        'skipped'
      );

      await expectServiceError(
        telemetryExportDestinationService.listDestinations({
          organization: fixture.organization
        }),
        'telemetry_export_not_enabled'
      );
      await expectServiceError(
        telemetryExportSourceService.updateSource({
          organization: fixture.organization,
          auditScope: fixture.auditScope,
          kind: 'audit_logs',
          input: { status: 'active' }
        }),
        'telemetry_export_not_enabled'
      );
    });
  });

  describe('audit log producer', () => {
    let org = useOrganization();
    let receiver = useDatadogReceiver();

    it('exports new audit logs to subscribed destinations', async () => {
      let fixture = await loadOrganizationFixture(org.ids);
      let { apiKey } = await createSubscribedDestination(fixture);

      let auditLog = await recordAuditedAction(org);

      await eventually(
        async () => {
          await pushAuditLogs({ organizationOid: fixture.organization.oid });
          expect(receiver.auditLogIds(apiKey)).toContain(auditLog.id);
        },
        { timeoutMs: 60_000, intervalMs: 500 }
      );

      let cursor = await exportCursor(fixture);
      expect(cursor!.lastAuditLogOid).not.toBeNull();
      expect(cursor!.processedRevision).toBeGreaterThan(0n);
      expect(receiver.auditLogIds(apiKey).filter(id => id == auditLog.id)).toHaveLength(1);
    }, 240_000);
  });

  describe('audit log producer without subscribers', () => {
    let org = useOrganization();
    let receiver = useDatadogReceiver();

    it('skips audit logs that happened while nobody was subscribed', async () => {
      let fixture = await loadOrganizationFixture(org.ids);
      let config = datadogConfig();

      let destination = await telemetryExportDestinationService.createDestination({
        organization: fixture.organization,
        auditScope: fixture.auditScope,
        input: { provider: 'datadog', name: 'Late subscriber', config }
      });
      let unsubscribed = await recordAuditedAction(org);

      expect(await pushAuditLogs({ organizationOid: fixture.organization.oid })).toBe('idle');

      let head = await db.auditLog.findFirst({
        where: { organizationOid: fixture.organization.oid },
        orderBy: { oid: 'desc' },
        select: { oid: true }
      });
      expect((await exportCursor(fixture))!.lastAuditLogOid! >= head!.oid).toBe(true);

      await telemetryExportSourceService.updateSource({
        organization: fixture.organization,
        auditScope: fixture.auditScope,
        kind: 'audit_logs',
        input: { status: 'active', destinationIds: [destination.id] }
      });
      let subscribed = await recordAuditedAction(org);

      await eventually(
        async () => {
          await pushAuditLogs({ organizationOid: fixture.organization.oid });
          expect(receiver.auditLogIds(config.apiKey)).toContain(subscribed.id);
        },
        { timeoutMs: 60_000, intervalMs: 500 }
      );
      expect(receiver.auditLogIds(config.apiKey)).not.toContain(unsubscribed.id);
    }, 360_000);
  });
});
