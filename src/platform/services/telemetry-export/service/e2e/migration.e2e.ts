import { eventually, uniqueId } from '@metorial/e2e';
import { describe, expect, it } from 'vitest';
import { telemetryExport } from './support/client';
import {
  auditRecord,
  createDatadogDestination,
  eventTypes,
  pushAuditRecords,
  subscribeAuditLogs,
  type Tenant,
  useTenant
} from './support/fixtures';
import { acceptedWithKey, datadogLogsOf, useReceiver } from './support/receiver';

let legacyStream = (
  overrides: Partial<
    Parameters<
      typeof telemetryExport.migration.importLegacyAuditLogStreams
    >[0]['streams'][number]
  > = {}
) => ({
  legacyAuditLogStreamId: uniqueId('als'),
  provider: 'datadog' as const,
  name: 'Legacy Datadog',
  config: { apiKey: uniqueId('dd-legacy'), site: 'datadoghq.com' },
  enabled: true,
  isPausedDueToError: false,
  ...overrides
});

let importStreams = (tenant: Tenant, streams: ReturnType<typeof legacyStream>[]) =>
  telemetryExport.migration.importLegacyAuditLogStreams({
    organizationId: tenant.organizationId,
    streams
  });

describe('telemetry-export legacy migration', () => {
  let tenant = useTenant();
  let receiver = useReceiver();

  it('imports legacy streams as destinations of the audit log source', async () => {
    let active = legacyStream();
    let disabled = legacyStream({ name: 'Disabled', enabled: false });
    let paused = legacyStream({
      name: 'Paused',
      isPausedDueToError: true,
      errorMessage: 'Datadog delivery failed with HTTP 403'
    });

    let result = await importStreams(tenant, [active, disabled, paused]);
    expect(result.source).toMatchObject({ kind: 'audit_logs', status: 'active' });
    expect(result.destinations.map(item => item.legacyAuditLogStreamId)).toEqual([
      active.legacyAuditLogStreamId,
      disabled.legacyAuditLogStreamId,
      paused.legacyAuditLogStreamId
    ]);
    expect(result.source.destinationIds).toEqual(
      result.destinations.map(item => item.destinationId)
    );

    let destinations = await telemetryExport.destination.list({
      organizationId: tenant.organizationId
    });
    let byStream = Object.fromEntries(
      destinations.map(destination => [destination.legacyAuditLogStreamId, destination])
    );

    expect(byStream[active.legacyAuditLogStreamId]).toMatchObject({
      name: 'Legacy Datadog',
      status: 'active',
      config: { site: 'datadoghq.com' },
      health: { status: 'healthy' },
      sourceKinds: ['audit_logs']
    });
    expect(byStream[disabled.legacyAuditLogStreamId]!.status).toBe('disabled');
    expect(byStream[paused.legacyAuditLogStreamId]!.health).toMatchObject({
      status: 'paused',
      lastErrorMessage: 'Datadog delivery failed with HTTP 403'
    });
    expect(JSON.stringify(destinations)).not.toContain(active.config.apiKey);

    expect(await eventTypes(tenant, byStream[active.legacyAuditLogStreamId]!.id)).toEqual([
      'destination_migrated'
    ]);
  });

  it('is idempotent and keeps destinations added in the meantime', async () => {
    let { destination } = await createDatadogDestination(tenant);
    await subscribeAuditLogs(tenant, [destination.id]);

    let stream = legacyStream();
    let first = await importStreams(tenant, [stream]);
    let second = await importStreams(tenant, [stream]);

    expect(second.destinations).toEqual(first.destinations);
    expect(second.source.targets.map(target => target.id)).toEqual(
      first.source.targets.map(target => target.id)
    );
    expect(second.source.destinationIds).toEqual([
      destination.id,
      first.destinations[0]!.destinationId
    ]);
    expect(
      (await telemetryExport.destination.list({ organizationId: tenant.organizationId }))
        .length
    ).toBe(2);
  });

  it('skips records the legacy stream already delivered', async () => {
    let delivered = auditRecord(tenant);
    let pending = auditRecord(tenant);
    let stream = legacyStream({ skipThroughSourceKey: delivered.sourceKey });

    await importStreams(tenant, [stream]);
    await pushAuditRecords(tenant, [delivered, pending]);

    await eventually(async () =>
      expect(
        datadogLogsOf(acceptedWithKey(receiver, stream.config.apiKey)).map(
          log => log.audit_log.id
        )
      ).toEqual([pending.id])
    );
  });

  it('rejects an invalid legacy config without importing anything', async () => {
    await expect(
      importStreams(tenant, [legacyStream({ config: { apiKey: 'key', site: 'example.com' } })])
    ).rejects.toThrow();

    expect(
      await telemetryExport.destination.list({ organizationId: tenant.organizationId })
    ).toEqual([]);
  });
});
