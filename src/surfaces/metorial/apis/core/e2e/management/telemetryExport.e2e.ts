import {
  authClients,
  eventuallyAudited,
  expectAuthMatrix,
  expectError,
  expectOk,
  expectPresented,
  listAll,
  metorialEndpoints,
  rest,
  uniqueId,
  useMember,
  useOrganization
} from '@metorial/e2e';
import { db, loadOrganizationFixture } from '@metorial/e2e/db';
import { describe, expect, it } from 'vitest';

let datadogBody = (overrides: Record<string, unknown> = {}) => ({
  provider: 'datadog',
  name: uniqueId('Datadog'),
  config: { apiKey: uniqueId('dd-key'), site: 'datadoghq.com' },
  ...overrides
});

describe('api-core management: telemetry export', () => {
  let org = useOrganization();
  let otherOrg = useOrganization();
  let member = useMember(org);

  let dashboardPath = (path: string) =>
    `/dashboard/organizations/${org.ids.organizationId}/telemetry-export${path}`;

  let createDestination = async (overrides: Record<string, unknown> = {}) => {
    let body = datadogBody(overrides);
    let destination = expectOk(
      await org.clients.management.post('/organization/telemetry-export/destinations', body)
    );

    return { destination, apiKey: (body.config as { apiKey: string }).apiKey };
  };

  it('authenticates destination routes per credential', async () => {
    let { destination } = await createDestination();
    let clients = authClients(org, {
      member: member.clients.rest,
      otherSession: rest(metorialEndpoints().api, { session: otherOrg.session })
    });

    let responses = await expectAuthMatrix(
      clients,
      (client, name) =>
        client.get(
          ['session', 'member', 'otherSession'].includes(name)
            ? dashboardPath('/destinations')
            : '/organization/telemetry-export/destinations'
        ),
      {
        none: 401,
        session: 200,
        management: 200,
        instance: [401, 403],
        member: 200,
        otherSession: 404
      }
    );
    expect(responses.session.body.items.map((item: any) => item.id)).toContain(destination.id);

    expectError(
      await member.clients.rest.post(dashboardPath('/destinations'), datadogBody()),
      403
    );
  });

  it('runs the destination lifecycle and never exposes secrets', async () => {
    let { destination, apiKey } = await createDestination({ description: 'Main logs' });
    expectPresented(destination, 'organization.telemetry_export.destination');
    expect(destination).toMatchObject({
      organization_id: org.ids.organizationId,
      provider: 'datadog',
      description: 'Main logs',
      status: 'active',
      config: { site: 'datadoghq.com' },
      health: { status: 'healthy', last_error_message: null, last_delivered_at: null },
      source_kinds: [],
      audit_log_stream_id: null
    });

    let base = `/organization/telemetry-export/destinations/${destination.id}`;
    let fetched = expectOk(await org.clients.management.get(base));
    let updated = expectOk(
      await org.clients.management.patch(base, { name: 'Renamed', status: 'disabled' })
    );
    expect(updated).toMatchObject({ name: 'Renamed', status: 'disabled' });

    let resumed = expectOk(await org.clients.management.post(`${base}/resume`, {}));
    expect(resumed.id).toBe(destination.id);

    let events = expectOk(await org.clients.management.get(`${base}/events`));
    expect(events.items.map((event: any) => event.type)).toEqual([
      'destination_resumed',
      'destination_updated',
      'destination_disabled',
      'destination_created'
    ]);
    for (let event of events.items)
      expectPresented(event, 'organization.telemetry_export.event');
    expect(events.pagination.has_more_after).toBe(false);

    let older = expectOk(
      await org.clients.management.get(`${base}/events`, {
        query: { before: events.items[1].id }
      })
    );
    expect(older.items.map((event: any) => event.type)).toEqual([
      'destination_disabled',
      'destination_created'
    ]);

    expect(JSON.stringify([destination, fetched, updated, resumed, events])).not.toContain(
      apiKey
    );

    let deleted = expectOk(await org.clients.management.delete(base));
    expect(deleted.id).toBe(destination.id);
    expectError(await org.clients.management.get(base), 404, 'not_found');
  });

  it('records an audit trail without secrets', async () => {
    let { destination, apiKey } = await createDestination();
    let base = `/organization/telemetry-export/destinations/${destination.id}`;

    expectOk(await org.clients.management.patch(base, { name: 'Audited' }));
    expectOk(await org.clients.management.post(`${base}/resume`, {}));
    expectOk(
      await org.clients.management.patch('/organization/telemetry-export/sources/audit_logs', {
        status: 'active',
        destination_ids: [destination.id],
        filter: {}
      })
    );
    expectOk(await org.clients.management.delete(base));

    let entries = await eventuallyAudited(async () => {
      let auditLogs = await listAll(org.clients.management, '/organization/audit-logs');
      let entries = auditLogs.filter(
        item =>
          (item.resource == 'telemetry_export_destination' &&
            item.payload?.id == destination.id) ||
          (item.resource == 'telemetry_export_source' &&
            item.payload?.destinationIds?.includes(destination.id))
      );
      expect(entries.map(item => `${item.resource}.${item.action}`).sort()).toEqual([
        'telemetry_export_destination.create',
        'telemetry_export_destination.delete',
        'telemetry_export_destination.resume',
        'telemetry_export_destination.update',
        'telemetry_export_source.update'
      ]);
      return entries;
    });

    expect(JSON.stringify(entries)).not.toContain(apiKey);
    expect(
      entries.find(
        item => item.resource == 'telemetry_export_destination' && item.action == 'create'
      )
    ).toMatchObject({
      actor: { type: 'organization_actor' },
      payload: { provider: 'datadog', configRedacted: { site: 'datadoghq.com' } }
    });
    expect(
      entries.find(item => item.resource == 'telemetry_export_source')?.payload
    ).toMatchObject({
      kind: 'audit_logs',
      status: 'active',
      destinationIds: [destination.id]
    });
  }, 240_000);

  it('tests a destination and reports the outcome', async () => {
    let { destination } = await createDestination();

    let result = expectOk(
      await org.clients.management.post(
        `/organization/telemetry-export/destinations/${destination.id}/test`,
        {}
      )
    );
    expectPresented(result, 'organization.telemetry_export.destination_test');
    expect(typeof result.success).toBe('boolean');
    if (!result.success) {
      expect(result.error).toMatchObject({
        code: expect.stringMatching(/^(network_error|provider_error|http_error)$/),
        message: expect.any(String)
      });
    }
  });

  it('validates destination bodies', async () => {
    let create = (body: unknown) =>
      org.clients.management.post('/organization/telemetry-export/destinations', body);

    expectError(await create({ ...datadogBody(), provider: 'elastic' }), 400, 'invalid_data');
    expectError(await create({ provider: 'datadog', config: {} }), 400, 'invalid_data');
    expectError(await create({ ...datadogBody(), name: '' }), 400, 'invalid_data');
    expectError(
      await create(datadogBody({ config: { apiKey: 'key', site: 'example.com' } })),
      400,
      'invalid_data'
    );
    expectError(
      await create({
        provider: 'splunk',
        name: 'Splunk',
        config: { endpoint: 'https://splunk.example.com/services/collector', token: 't' }
      }),
      400,
      'invalid_data'
    );

    let { destination } = await createDestination();
    expectError(
      await org.clients.management.patch(
        `/organization/telemetry-export/destinations/${destination.id}`,
        { status: 'paused' }
      ),
      400,
      'invalid_data'
    );
  });

  it('configures the audit log source', async () => {
    let first = await createDestination();
    let second = await createDestination();

    let sources = expectOk(
      await org.clients.management.get('/organization/telemetry-export/sources')
    );
    expect(sources.items.map((source: any) => source.kind)).toEqual([
      'audit_logs',
      'agent_tracking',
      'ai_gateway'
    ]);
    for (let source of sources.items)
      expectPresented(source, 'organization.telemetry_export.source');

    let updated = expectOk(
      await org.clients.management.patch('/organization/telemetry-export/sources/audit_logs', {
        status: 'active',
        destination_ids: [first.destination.id, second.destination.id],
        filter: { types: ['organization_member.create'] }
      })
    );
    expectPresented(updated, 'organization.telemetry_export.source');
    expect(updated).toMatchObject({
      kind: 'audit_logs',
      organization_id: org.ids.organizationId,
      status: 'active',
      destination_ids: [first.destination.id, second.destination.id],
      filter: { project_ids: [], instance_ids: [], types: ['organization_member.create'] }
    });
    expect(updated.targets).toHaveLength(2);

    let fetched = expectOk(
      await org.clients.management.get('/organization/telemetry-export/sources/audit_logs')
    );
    expect(fetched.destination_ids).toEqual(updated.destination_ids);

    let destination = expectOk(
      await org.clients.management.get(
        `/organization/telemetry-export/destinations/${first.destination.id}`
      )
    );
    expect(destination.source_kinds).toEqual(['audit_logs']);

    expectOk(
      await org.clients.management.patch('/organization/telemetry-export/sources/audit_logs', {
        status: 'inactive',
        destination_ids: [],
        filter: {}
      })
    );
  });

  it('validates source requests', async () => {
    let source = (kind: string, body: unknown) =>
      org.clients.management.patch(`/organization/telemetry-export/sources/${kind}`, body);

    expectError(await source('audit_logs', { status: 'paused' }), 400, 'invalid_data');
    expectError(await source('audit_logs', { destination_ids: 'dest' }), 400, 'invalid_data');
    expectError(await source('unknown', { status: 'active' }), 400);
    expectError(
      await source('agent_tracking', { status: 'active' }),
      400,
      'source_not_available'
    );
    expectError(
      await source('audit_logs', { destination_ids: [uniqueId('missing')] }),
      404,
      'not_found'
    );
  });

  it('keeps destinations inside their organization', async () => {
    let { destination } = await createDestination();
    let other = otherOrg.clients.management;
    let base = `/organization/telemetry-export/destinations/${destination.id}`;

    expectError(await other.get(base), 404, 'not_found');
    expectError(await other.patch(base, { name: 'Taken' }), 404, 'not_found');
    expectError(await other.delete(base), 404, 'not_found');
    expectError(await other.post(`${base}/test`, {}), 404, 'not_found');
    expectError(await other.get(`${base}/events`), 404, 'not_found');
    expectError(
      await other.patch('/organization/telemetry-export/sources/audit_logs', {
        destination_ids: [destination.id]
      }),
      404,
      'not_found'
    );

    let listed = expectOk(await other.get('/organization/telemetry-export/destinations'));
    expect(listed.items.map((item: any) => item.id)).not.toContain(destination.id);
  });

  it('replaces legacy audit log stream writes for organizations on data exports', async () => {
    let streams = '/organization/audit-log-streams';
    let body = {
      provider: 'datadog',
      provider_data: { apiKey: uniqueId('dd-key'), site: 'datadoghq.com' }
    };

    expectError(
      await org.clients.management.post(streams, body),
      409,
      'audit_log_streams_replaced'
    );
    expectOk(await org.clients.management.get(streams));
  });
});

describe('api-core management: telemetry export for legacy organizations', () => {
  let org = useOrganization();

  it('keeps data exports closed until the organization is migrated', async () => {
    let fixture = await loadOrganizationFixture(org.ids);
    await db.organization.update({
      where: { oid: fixture.organization.oid },
      data: { telemetryExportMode: 'legacy' }
    });

    expectError(
      await org.clients.management.get('/organization/telemetry-export/destinations'),
      403,
      'forbidden'
    );

    let created = expectOk(
      await org.clients.management.post('/organization/audit-log-streams', {
        provider: 'datadog',
        provider_data: { apiKey: uniqueId('dd-key'), site: 'datadoghq.com' }
      })
    );
    expect(created.status).toBe('active');
  });
});
