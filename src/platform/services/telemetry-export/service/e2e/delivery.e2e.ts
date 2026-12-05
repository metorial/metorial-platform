import { eventually, expectServiceError, uniqueId } from '@metorial/e2e';
import { describe, expect, it } from 'vitest';
import { telemetryExport } from './support/client';
import {
  auditRecord,
  createDatadogDestination,
  createSplunkDestination,
  createTenant,
  destinationHealth,
  eventTypes,
  pushAuditRecords,
  subscribeAuditLogs,
  type Tenant,
  useTenant
} from './support/fixtures';
import {
  acceptedWithKey,
  datadogApiKeyOf,
  datadogLogsOf,
  requestsWithKey,
  splunkEventsOf,
  useReceiver
} from './support/receiver';

let targetOf = async (tenant: Tenant, destinationId: string) => {
  let targets = await telemetryExport.source.listTargets({
    organizationId: tenant.organizationId,
    kind: 'audit_logs'
  });

  return targets.find(target => target.destinationId == destinationId)!;
};

describe('telemetry-export delivery', () => {
  let tenant = useTenant();
  let receiver = useReceiver();

  let deliveredIds = (key: string) =>
    datadogLogsOf(acceptedWithKey(receiver, key)).map(log => log.audit_log.id as string);

  it('accepts nothing while no destination subscribes', async () => {
    expect(await pushAuditRecords(tenant, [auditRecord(tenant)])).toEqual({
      status: 'no_subscribers',
      seq: null
    });

    let { destination } = await createDatadogDestination(tenant, { status: 'disabled' });
    await subscribeAuditLogs(tenant, [destination.id]);

    expect((await pushAuditRecords(tenant, [auditRecord(tenant)])).status).toBe(
      'no_subscribers'
    );
  });

  it('delivers pushed records to Datadog', async () => {
    let { destination, apiKey } = await createDatadogDestination(tenant);
    await subscribeAuditLogs(tenant, [destination.id]);

    let records = [auditRecord(tenant), auditRecord(tenant), auditRecord(tenant)];
    let pushed = await pushAuditRecords(tenant, records);
    expect(pushed).toMatchObject({ status: 'accepted', seq: '1' });

    await eventually(async () =>
      expect(deliveredIds(apiKey)).toEqual(records.map(record => record.id))
    );

    let [request] = requestsWithKey(receiver, apiKey);
    expect(request).toMatchObject({
      host: 'http-intake.logs.datadoghq.com',
      path: '/api/v2/logs'
    });
    expect(datadogLogsOf([request!])[0]).toMatchObject({
      service: 'metorial',
      ddsource: 'metorial-audit-log',
      message: 'organization_member.create',
      audit_log: { resource: 'organization_member', action: 'create' }
    });

    await eventually(async () => {
      let target = await targetOf(tenant, destination.id);
      expect(target).toMatchObject({ deliveredRecordCount: 3, pendingBatchCount: 0 });
      expect((await destinationHealth(tenant, destination.id)).lastDeliveredAt).toBeTruthy();
    });
  });

  it('delivers pushed records to Splunk', async () => {
    let { destination, token } = await createSplunkDestination(tenant);
    await subscribeAuditLogs(tenant, [destination.id]);

    let record = auditRecord(tenant);
    await pushAuditRecords(tenant, [record]);

    await eventually(async () => expect(requestsWithKey(receiver, token)).toHaveLength(1));

    let [request] = requestsWithKey(receiver, token);
    expect(request).toMatchObject({
      host: 'e2e.splunkcloud.com',
      path: '/services/collector/event'
    });
    expect(splunkEventsOf([request!])).toEqual([
      {
        time: Date.parse(record.timestamp) / 1000,
        event: record.attributes,
        index: 'metorial'
      }
    ]);
  });

  it('fans out to every subscribed destination', async () => {
    let datadog = await createDatadogDestination(tenant);
    let splunk = await createSplunkDestination(tenant);
    await subscribeAuditLogs(tenant, [datadog.destination.id, splunk.destination.id]);

    let record = auditRecord(tenant);
    await pushAuditRecords(tenant, [record]);

    await eventually(async () => {
      expect(deliveredIds(datadog.apiKey)).toEqual([record.id]);
      expect(splunkEventsOf(requestsWithKey(receiver, splunk.token))).toHaveLength(1);
    });
  });

  it('accepts a retried push only once', async () => {
    let { destination, apiKey } = await createDatadogDestination(tenant);
    await subscribeAuditLogs(tenant, [destination.id]);

    let input = {
      organizationId: tenant.organizationId,
      source: 'audit_logs' as const,
      idempotencyKey: uniqueId('push'),
      records: [auditRecord(tenant)]
    };

    let [first, second] = await Promise.all([
      telemetryExport.ingest.push(input),
      telemetryExport.ingest.push(input)
    ]);
    expect([first.status, second.status].sort()).toEqual(['accepted', 'duplicate']);
    expect(first.seq).toBe(second.seq);

    let third = await telemetryExport.ingest.push(input);
    expect(third).toEqual({ status: 'duplicate', seq: first.seq });

    let sentinel = auditRecord(tenant);
    await pushAuditRecords(tenant, [sentinel]);

    await eventually(async () =>
      expect(deliveredIds(apiKey)).toEqual([input.records[0]!.id, sentinel.id])
    );
  });

  it('validates pushed records', async () => {
    let { destination } = await createDatadogDestination(tenant);
    await subscribeAuditLogs(tenant, [destination.id]);
    let other = await createTenant();

    await expectServiceError(pushAuditRecords(tenant, []), 'invalid_record_count');
    await expectServiceError(
      pushAuditRecords(tenant, [
        auditRecord(tenant, { organizationId: other.organizationId })
      ]),
      'organization_mismatch'
    );
    await expectServiceError(
      pushAuditRecords(tenant, [auditRecord(tenant, { projectId: other.project.id })]),
      'unknown_scope'
    );
    await expectServiceError(
      pushAuditRecords(tenant, [auditRecord(tenant, { instanceId: uniqueId('inst') })]),
      'unknown_scope'
    );
    await expect(
      pushAuditRecords(tenant, [auditRecord(tenant, { signal: 'unknown' as any })])
    ).rejects.toThrow();

    let target = await targetOf(tenant, destination.id);
    expect(target.pendingBatchCount).toBe(0);
  });

  it('applies the source filter', async () => {
    let { destination, apiKey } = await createDatadogDestination(tenant);
    await subscribeAuditLogs(tenant, [destination.id]);
    await telemetryExport.source.update({
      organizationId: tenant.organizationId,
      kind: 'audit_logs',
      filter: { projectIds: [tenant.project.id], types: ['organization_member.create'] }
    });

    let matching = auditRecord(tenant, { projectId: tenant.project.id });
    let otherType = auditRecord(tenant, {
      projectId: tenant.project.id,
      type: 'organization_member.delete'
    });
    let noProject = auditRecord(tenant);
    let last = auditRecord(tenant, {
      projectId: tenant.project.id,
      instanceId: tenant.instance.id
    });
    await pushAuditRecords(tenant, [matching, otherType, noProject, last]);

    await eventually(async () => {
      let target = await targetOf(tenant, destination.id);
      expect(target.pendingBatchCount).toBe(0);
      expect(deliveredIds(apiKey)).toEqual([matching.id, last.id]);
    });
  });

  it('holds records for a disabled destination and delivers them once enabled', async () => {
    let held = await createDatadogDestination(tenant);
    let sentinel = await createDatadogDestination(tenant);
    await subscribeAuditLogs(tenant, [held.destination.id, sentinel.destination.id]);
    await telemetryExport.destination.update({
      organizationId: tenant.organizationId,
      destinationId: held.destination.id,
      status: 'disabled'
    });

    let record = auditRecord(tenant);
    await pushAuditRecords(tenant, [record]);

    await eventually(async () => expect(deliveredIds(sentinel.apiKey)).toEqual([record.id]));
    expect(requestsWithKey(receiver, held.apiKey)).toEqual([]);
    expect((await targetOf(tenant, held.destination.id)).pendingBatchCount).toBe(1);

    await telemetryExport.destination.update({
      organizationId: tenant.organizationId,
      destinationId: held.destination.id,
      status: 'active'
    });

    await eventually(async () => expect(deliveredIds(held.apiKey)).toEqual([record.id]));
    expect(await eventTypes(tenant, held.destination.id)).toContain('destination_enabled');
  });

  it('only sends records pushed after a destination was attached', async () => {
    let first = await createDatadogDestination(tenant);
    await subscribeAuditLogs(tenant, [first.destination.id]);

    let before = auditRecord(tenant);
    await pushAuditRecords(tenant, [before]);
    await eventually(async () => expect(deliveredIds(first.apiKey)).toEqual([before.id]));

    let second = await createDatadogDestination(tenant);
    await subscribeAuditLogs(tenant, [first.destination.id, second.destination.id]);

    let after = auditRecord(tenant);
    await pushAuditRecords(tenant, [after]);

    await eventually(async () => {
      expect(deliveredIds(first.apiKey)).toEqual([before.id, after.id]);
      expect(deliveredIds(second.apiKey)).toEqual([after.id]);
    });
  });

  it('stops delivering to a deleted destination', async () => {
    let deleted = await createDatadogDestination(tenant);
    let sentinel = await createDatadogDestination(tenant);
    await subscribeAuditLogs(tenant, [deleted.destination.id, sentinel.destination.id]);
    await telemetryExport.destination.delete({
      organizationId: tenant.organizationId,
      destinationId: deleted.destination.id
    });

    let record = auditRecord(tenant);
    await pushAuditRecords(tenant, [record]);

    await eventually(async () => expect(deliveredIds(sentinel.apiKey)).toEqual([record.id]));
    expect(requestsWithKey(receiver, deleted.apiKey)).toEqual([]);
  });

  it('backs off on an outage and recovers when the config changes', async () => {
    let failingKey = uniqueId('dd-outage');
    let { destination } = await createDatadogDestination(tenant, { apiKey: failingKey });
    await subscribeAuditLogs(tenant, [destination.id]);
    receiver.respond(request =>
      datadogApiKeyOf(request) == failingKey ? { status: 503, body: {} } : undefined
    );

    let record = auditRecord(tenant);
    await pushAuditRecords(tenant, [record]);

    await eventually(async () => {
      let target = await targetOf(tenant, destination.id);
      expect(target).toMatchObject({
        health: 'failing',
        consecutiveErrorCount: 1,
        lastErrorCode: 'transient',
        pendingBatchCount: 1
      });
      expect(target.nextAttemptAt).toBeTruthy();
    });

    let health = await destinationHealth(tenant, destination.id);
    expect(health.status).toBe('failing');
    expect(health.lastErrorMessage).toContain('HTTP 503');
    expect(await eventTypes(tenant, destination.id)).toContain('delivery_error');

    let workingKey = uniqueId('dd-key');
    await telemetryExport.destination.update({
      organizationId: tenant.organizationId,
      destinationId: destination.id,
      config: { apiKey: workingKey }
    });

    await eventually(async () => expect(deliveredIds(workingKey)).toEqual([record.id]));
    await eventually(async () => {
      expect((await destinationHealth(tenant, destination.id)).status).toBe('healthy');
      expect(await eventTypes(tenant, destination.id)).toContain('delivery_recovered');
    });
  });

  it('pauses after repeated auth failures and resumes on request', async () => {
    let prefix = uniqueId('dd-revoked');
    let rejecting = true;
    receiver.respond(request =>
      rejecting && datadogApiKeyOf(request)?.startsWith(prefix)
        ? { status: 401, body: { errors: ['Unauthorized'] } }
        : undefined
    );

    let { destination } = await createDatadogDestination(tenant, { apiKey: `${prefix}-0` });
    await subscribeAuditLogs(tenant, [destination.id]);

    let record = auditRecord(tenant);
    await pushAuditRecords(tenant, [record]);

    for (let attempt = 1; attempt <= 5; attempt++) {
      if (attempt > 1) {
        await telemetryExport.destination.update({
          organizationId: tenant.organizationId,
          destinationId: destination.id,
          config: { apiKey: `${prefix}-${attempt}` }
        });
      }

      await eventually(async () =>
        expect((await targetOf(tenant, destination.id)).consecutiveErrorCount).toBe(attempt)
      );
    }

    let paused = await targetOf(tenant, destination.id);
    expect(paused).toMatchObject({
      health: 'paused',
      lastErrorCode: 'auth',
      nextAttemptAt: null
    });
    expect(paused.pausedAt).toBeTruthy();
    expect((await destinationHealth(tenant, destination.id)).status).toBe('paused');
    expect(await eventTypes(tenant, destination.id)).toContain('delivery_paused');

    rejecting = false;
    let resumed = await telemetryExport.destination.resume({
      organizationId: tenant.organizationId,
      destinationId: destination.id
    });
    expect(resumed.health.status).toBe('healthy');

    await eventually(async () => expect(deliveredIds(`${prefix}-5`)).toEqual([record.id]));
    expect(await eventTypes(tenant, destination.id)).toContain('destination_resumed');
  });
});
