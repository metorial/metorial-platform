import { expectServiceError, uniqueId } from '@metorial/e2e';
import { describe, expect, it } from 'vitest';
import { telemetryExport } from './support/client';
import {
  createDatadogDestination,
  createSplunkDestination,
  createTenant,
  eventTypes,
  subscribeAuditLogs,
  useTenant
} from './support/fixtures';
import {
  datadogApiKeyOf,
  datadogLogsOf,
  requestsWithKey,
  splunkTokenOf,
  useReceiver
} from './support/receiver';

describe('telemetry-export destinations', () => {
  let tenant = useTenant();
  let receiver = useReceiver();

  it('creates, gets, lists, updates and deletes a destination', async () => {
    let { destination } = await createDatadogDestination(tenant, { name: 'Prod Datadog' });

    expect(destination).toMatchObject({
      object: 'telemetry_export#destination',
      provider: 'datadog',
      name: 'Prod Datadog',
      description: null,
      status: 'active',
      config: { site: 'datadoghq.com' },
      health: { status: 'healthy', lastErrorMessage: null, lastDeliveredAt: null },
      sourceKinds: [],
      legacyAuditLogStreamId: null,
      deletedAt: null
    });

    let fetched = await telemetryExport.destination.get({
      organizationId: tenant.organizationId,
      destinationId: destination.id
    });
    expect(fetched.id).toBe(destination.id);

    let listed = await telemetryExport.destination.list({
      organizationId: tenant.organizationId
    });
    expect(listed.map(item => item.id)).toEqual([destination.id]);

    let updated = await telemetryExport.destination.update({
      organizationId: tenant.organizationId,
      destinationId: destination.id,
      name: 'Renamed',
      description: 'Main logs',
      status: 'disabled'
    });
    expect(updated).toMatchObject({
      name: 'Renamed',
      description: 'Main logs',
      status: 'disabled'
    });

    let deleted = await telemetryExport.destination.delete({
      organizationId: tenant.organizationId,
      destinationId: destination.id
    });
    expect(deleted.deletedAt).toBeTruthy();

    await expectServiceError(
      telemetryExport.destination.get({
        organizationId: tenant.organizationId,
        destinationId: destination.id
      }),
      'not_found'
    );
    expect(
      await telemetryExport.destination.list({ organizationId: tenant.organizationId })
    ).toEqual([]);
  });

  it('never returns secrets', async () => {
    let { destination, apiKey } = await createDatadogDestination(tenant);
    let splunk = await createSplunkDestination(tenant);

    expect(destination.config).toEqual({ site: 'datadoghq.com' });
    expect(splunk.destination.config).toEqual({
      endpoint: 'https://e2e.splunkcloud.com/services/collector/event',
      index: 'metorial'
    });

    let listed = JSON.stringify(
      await telemetryExport.destination.list({ organizationId: tenant.organizationId })
    );
    expect(listed).not.toContain(apiKey);
    expect(listed).not.toContain(splunk.token);
  });

  it('merges config updates so secrets can be kept', async () => {
    let { destination } = await createDatadogDestination(tenant);

    let updated = await telemetryExport.destination.update({
      organizationId: tenant.organizationId,
      destinationId: destination.id,
      config: { site: 'datadoghq.eu' }
    });
    expect(updated.config).toEqual({ site: 'datadoghq.eu' });

    let tested = await telemetryExport.destination.test({
      organizationId: tenant.organizationId,
      destinationId: destination.id
    });
    expect(tested.success).toBe(true);
  });

  it('validates provider config', async () => {
    let create = (provider: 'datadog' | 'splunk', config: Record<string, unknown>) =>
      telemetryExport.destination.create({
        organizationId: tenant.organizationId,
        provider,
        name: 'Invalid',
        config
      });

    await expectServiceError(
      create('datadog', { apiKey: 'key', site: 'example.com' }),
      'invalid_data'
    );
    await expectServiceError(create('datadog', { site: 'datadoghq.com' }), 'invalid_data');
    await expectServiceError(
      create('splunk', {
        endpoint: 'http://e2e.splunkcloud.com/services/collector',
        token: 't'
      }),
      'invalid_data'
    );
    await expectServiceError(
      create('splunk', {
        endpoint: 'https://splunk.example.com/services/collector',
        token: 't'
      }),
      'invalid_data'
    );
    await expectServiceError(
      create('splunk', {
        endpoint: 'https://e2e.splunkcloud.com/services/collector',
        token: ''
      }),
      'invalid_data'
    );

    let { destination } = await createDatadogDestination(tenant);
    await expectServiceError(
      telemetryExport.destination.update({
        organizationId: tenant.organizationId,
        destinationId: destination.id,
        config: { site: 'evil.example.com' }
      }),
      'invalid_data'
    );

    expect(
      (await telemetryExport.destination.list({ organizationId: tenant.organizationId }))
        .length
    ).toBe(1);
  });

  it('accepts every documented Datadog site', async () => {
    for (let site of ['datadoghq.com', 'us3.datadoghq.com', 'datadoghq.eu', 'ddog-gov.com']) {
      let { destination } = await createDatadogDestination(tenant, { site });
      expect(destination.config).toEqual({ site });
    }
  });

  it('limits destinations per organization', async () => {
    for (let index = 0; index < 25; index++) await createDatadogDestination(tenant);

    await expectServiceError(createDatadogDestination(tenant), 'destination_limit_reached');
  });

  it('removes a deleted destination from its sources', async () => {
    let first = await createDatadogDestination(tenant);
    let second = await createDatadogDestination(tenant);
    await subscribeAuditLogs(tenant, [first.destination.id, second.destination.id]);

    await telemetryExport.destination.delete({
      organizationId: tenant.organizationId,
      destinationId: first.destination.id
    });

    let source = await telemetryExport.source.get({
      organizationId: tenant.organizationId,
      kind: 'audit_logs'
    });
    expect(source.destinationIds).toEqual([second.destination.id]);
  });

  it('records lifecycle events newest first', async () => {
    let { destination } = await createDatadogDestination(tenant);

    await telemetryExport.destination.update({
      organizationId: tenant.organizationId,
      destinationId: destination.id,
      status: 'disabled'
    });
    await telemetryExport.destination.update({
      organizationId: tenant.organizationId,
      destinationId: destination.id,
      name: 'Renamed'
    });

    expect(await eventTypes(tenant, destination.id)).toEqual([
      'destination_updated',
      'destination_disabled',
      'destination_created'
    ]);

    let [newest] = await telemetryExport.destination.listEvents({
      organizationId: tenant.organizationId,
      destinationId: destination.id,
      limit: 1
    });
    let older = await telemetryExport.destination.listEvents({
      organizationId: tenant.organizationId,
      destinationId: destination.id,
      before: newest!.id
    });
    expect(older.map(event => event.type)).toEqual([
      'destination_disabled',
      'destination_created'
    ]);
  });

  it('sends a test record and reports success', async () => {
    let { destination, apiKey } = await createDatadogDestination(tenant);

    let result = await telemetryExport.destination.test({
      organizationId: tenant.organizationId,
      destinationId: destination.id
    });
    expect(result).toEqual({ success: true, error: null });

    let [request] = requestsWithKey(receiver, apiKey);
    expect(request).toMatchObject({
      host: 'http-intake.logs.datadoghq.com',
      path: '/api/v2/logs'
    });
    expect(datadogLogsOf([request!])[0]).toMatchObject({
      ddsource: 'metorial-audit-log',
      audit_log: { resource: 'telemetry_export', action: 'test' }
    });
    expect(await eventTypes(tenant, destination.id)).toContain('test_succeeded');
  });

  it('reports a failed test without leaking the secret', async () => {
    let { destination, apiKey } = await createDatadogDestination(tenant);
    receiver.respond(request =>
      datadogApiKeyOf(request) == apiKey
        ? { status: 403, body: { errors: [`Forbidden for ${apiKey}`] } }
        : undefined
    );

    let result = await telemetryExport.destination.test({
      organizationId: tenant.organizationId,
      destinationId: destination.id
    });
    expect(result.success).toBe(false);
    expect(result.error).toMatchObject({ kind: 'auth', httpStatusCode: 403 });
    expect(JSON.stringify(result)).not.toContain(apiKey);

    let [event] = await telemetryExport.destination.listEvents({
      organizationId: tenant.organizationId,
      destinationId: destination.id,
      limit: 1
    });
    expect(event).toMatchObject({ type: 'test_failed' });
    expect(JSON.stringify(event)).not.toContain(apiKey);
  });

  it('reports a Splunk error code as a failed test', async () => {
    let { destination, token } = await createSplunkDestination(tenant);
    receiver.respond(request =>
      splunkTokenOf(request) == token
        ? { status: 200, body: { text: 'Invalid token', code: 4 } }
        : undefined
    );

    let result = await telemetryExport.destination.test({
      organizationId: tenant.organizationId,
      destinationId: destination.id
    });
    expect(result.success).toBe(false);
    expect(result.error).toMatchObject({ kind: 'auth', providerErrorCode: '4' });
  });

  it('keeps destinations isolated between organizations', async () => {
    let other = await createTenant();
    let { destination } = await createDatadogDestination(tenant);
    let scope = { organizationId: other.organizationId, destinationId: destination.id };

    await expectServiceError(telemetryExport.destination.get(scope), 'not_found');
    await expectServiceError(
      telemetryExport.destination.update({ ...scope, name: 'Taken' }),
      'not_found'
    );
    await expectServiceError(telemetryExport.destination.delete(scope), 'not_found');
    await expectServiceError(telemetryExport.destination.resume(scope), 'not_found');
    await expectServiceError(telemetryExport.destination.test(scope), 'not_found');
    await expectServiceError(telemetryExport.destination.listEvents(scope), 'not_found');
    expect(
      await telemetryExport.destination.list({ organizationId: other.organizationId })
    ).toEqual([]);
  });

  it('rejects unknown providers', async () => {
    await expect(
      telemetryExport.destination.create({
        organizationId: tenant.organizationId,
        provider: 'elastic' as any,
        name: uniqueId('dest'),
        config: {}
      })
    ).rejects.toThrow();
  });
});
