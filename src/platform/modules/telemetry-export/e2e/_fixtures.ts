import {
  type BootstrappedOrganization,
  eventuallyAudited,
  expectOk,
  uniqueId
} from '@metorial/e2e';
import { db, type OrganizationFixture } from '@metorial/e2e/db';
import { auditLogService } from '@metorial/module-audit-log';
import { createServer, type Server } from 'node:http';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { telemetryExportDestinationService, telemetryExportSourceService } from '../src';

let receiverPort = 52192;

export type DeliveredLog = { apiKey: string; log: Record<string, any> };

// The e2e stack runs the telemetry export service with TELEMETRY_EXPORT_UPSTREAM_PROXY_URL
// pointing here, so every Datadog intake request arrives on this port.
export let useDatadogReceiver = () => {
  let logs: DeliveredLog[] = [];
  let server: Server;

  beforeAll(async () => {
    server = createServer(async (incoming, outgoing) => {
      let chunks: Buffer[] = [];
      for await (let chunk of incoming) chunks.push(chunk as Buffer);

      let apiKey = String(incoming.headers['dd-api-key'] ?? '');
      for (let log of JSON.parse(Buffer.concat(chunks).toString('utf8') || '[]')) {
        logs.push({ apiKey, log });
      }

      outgoing.writeHead(202, { 'content-type': 'application/json' });
      outgoing.end('{}');
    });

    await new Promise<void>(resolve =>
      server.listen(receiverPort, '0.0.0.0', () => resolve())
    );
  });

  beforeEach(() => void (logs.length = 0));

  afterAll(async () => void (await new Promise(resolve => server.close(resolve))));

  return {
    auditLogIds: (apiKey: string) =>
      logs
        .filter(entry => entry.apiKey == apiKey)
        .map(entry => entry.log.audit_log?.id as string)
  };
};

export let datadogConfig = () => ({ apiKey: uniqueId('dd-key'), site: 'datadoghq.com' });

export let createSubscribedDestination = async (fixture: OrganizationFixture) => {
  let config = datadogConfig();

  let destination = await telemetryExportDestinationService.createDestination({
    organization: fixture.organization,
    auditScope: fixture.auditScope,
    input: { provider: 'datadog', name: 'Datadog', config }
  });
  await telemetryExportSourceService.updateSource({
    organization: fixture.organization,
    auditScope: fixture.auditScope,
    kind: 'audit_logs',
    input: { status: 'active', destinationIds: [destination.id] }
  });

  return { destination, apiKey: config.apiKey };
};

export let listOrganizationAuditLogs = async (organizationId: string) =>
  (await (await auditLogService.listAuditLogs({ organizationId })).run({ limit: 100 })).items;

export let findAuditLog = async (organizationId: string, resource: string, action: string) => {
  let entry = (await listOrganizationAuditLogs(organizationId)).find(
    item => item.resource == resource && item.action == action
  );
  if (!entry) throw new Error(`No ${resource}.${action} audit log yet`);

  return entry;
};

export let setTelemetryExportMode = async (
  fixture: OrganizationFixture,
  mode: 'legacy' | 'telemetry_export'
) => {
  let organization = await db.organization.update({
    where: { oid: fixture.organization.oid },
    data: { telemetryExportMode: mode }
  });

  return { ...fixture, organization };
};

export let exportCursor = (fixture: OrganizationFixture) =>
  db.auditLogExportCursor.findUnique({ where: { organizationOid: fixture.organization.oid } });

// Audit listeners only run in the app processes, so an entry this suite can export has to come
// from an action taken through the API.
export let recordAuditedAction = async (org: BootstrappedOrganization) => {
  let destination = expectOk(
    await org.clients.management.post('/organization/telemetry-export/destinations', {
      provider: 'datadog',
      name: uniqueId('Audited'),
      config: datadogConfig()
    })
  );

  return await eventuallyAudited(async () => {
    let entry = (await listOrganizationAuditLogs(org.ids.organizationId)).find(
      item =>
        item.resource == 'telemetry_export_destination' &&
        item.action == 'create' &&
        (item.payload as any)?.id == destination.id
    );
    if (!entry) throw new Error(`No audit log for ${destination.id} yet`);

    return entry;
  });
};
