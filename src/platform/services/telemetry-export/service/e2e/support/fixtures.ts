import { uniqueId } from '@metorial/e2e';
import type { ExportRecordInput } from '@mtsrc/telemetry-export-spec';
import { beforeEach } from 'vitest';
import { telemetryExport } from './client';

export type Tenant = Awaited<ReturnType<typeof createTenant>>;

export let createTenant = async () => {
  let organization = await telemetryExport.scope.upsertOrganization({
    ref: uniqueId('org'),
    name: 'E2E organization'
  });
  let project = await telemetryExport.scope.upsertProject({
    organizationId: organization.id,
    ref: uniqueId('proj'),
    name: 'E2E project'
  });
  let instance = await telemetryExport.scope.upsertInstance({
    organizationId: organization.id,
    projectRef: project.id,
    ref: uniqueId('inst'),
    name: 'E2E instance'
  });

  return { organization, project, instance, organizationId: organization.id };
};

export let useTenant = () => {
  let tenant = {} as Tenant;

  beforeEach(async () => void Object.assign(tenant, await createTenant()));

  return tenant;
};

export let createDatadogDestination = async (
  tenant: Tenant,
  overrides: {
    name?: string;
    apiKey?: string;
    site?: string;
    status?: 'active' | 'disabled';
  } = {}
) => {
  let apiKey = overrides.apiKey ?? uniqueId('dd-key');

  let destination = await telemetryExport.destination.create({
    organizationId: tenant.organizationId,
    provider: 'datadog',
    name: overrides.name ?? 'Datadog',
    status: overrides.status,
    config: { apiKey, site: overrides.site ?? 'datadoghq.com' }
  });

  return { destination, apiKey };
};

export let createSplunkDestination = async (
  tenant: Tenant,
  overrides: { token?: string } = {}
) => {
  let token = overrides.token ?? uniqueId('splunk-token');

  let destination = await telemetryExport.destination.create({
    organizationId: tenant.organizationId,
    provider: 'splunk',
    name: 'Splunk',
    config: {
      endpoint: 'https://e2e.splunkcloud.com/services/collector/event',
      token,
      index: 'metorial'
    }
  });

  return { destination, token };
};

export let subscribeAuditLogs = async (tenant: Tenant, destinationIds: string[]) =>
  await telemetryExport.source.update({
    organizationId: tenant.organizationId,
    kind: 'audit_logs',
    status: 'active',
    destinationIds
  });

let sourceKeyCounter = 0;

export let auditRecord = (
  tenant: Tenant,
  overrides: Partial<ExportRecordInput> = {}
): ExportRecordInput => {
  let id = uniqueId('audit');

  return {
    id,
    type: 'organization_member.create',
    signal: 'log',
    timestamp: new Date().toISOString(),
    message: 'organization_member.create',
    organizationId: tenant.organizationId,
    sourceKey: `${Date.now().toString().padStart(16, '0')}-${String(sourceKeyCounter++).padStart(8, '0')}`,
    attributes: { id, resource: 'organization_member', action: 'create' },
    ...overrides
  };
};

export let pushAuditRecords = async (tenant: Tenant, records: ExportRecordInput[]) =>
  await telemetryExport.ingest.push({
    organizationId: tenant.organizationId,
    source: 'audit_logs',
    idempotencyKey: uniqueId('push'),
    records
  });

export let destinationHealth = async (tenant: Tenant, destinationId: string) =>
  (
    await telemetryExport.destination.get({
      organizationId: tenant.organizationId,
      destinationId
    })
  ).health;

export let eventTypes = async (tenant: Tenant, destinationId: string) =>
  (
    await telemetryExport.destination.listEvents({
      organizationId: tenant.organizationId,
      destinationId
    })
  ).map(event => event.type);
