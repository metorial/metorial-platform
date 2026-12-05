import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import type { Organization } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import type { DestinationProvider, DestinationStatus } from '@mtsrc/telemetry-export-spec';
import { toAuditDestination } from '../lib/audit';
import { requireTelemetryExport } from '../lib/client';
import { assertUsesTelemetryExport } from '../lib/mode';
import { upsertOrganizationScope } from '../lib/scope';

let connect = async (organization: Organization) => {
  assertUsesTelemetryExport(organization);

  let telemetryExport = requireTelemetryExport();
  await upsertOrganizationScope({ telemetryExport, organization });

  return { telemetryExport };
};

class TelemetryExportDestinationServiceImpl {
  async listDestinations(d: { organization: Organization }) {
    let { telemetryExport } = await connect(d.organization);

    return await telemetryExport.destination.list({ organizationId: d.organization.id });
  }

  async getDestination(d: { organization: Organization; destinationId: string }) {
    let { telemetryExport } = await connect(d.organization);

    return await telemetryExport.destination.get({
      organizationId: d.organization.id,
      destinationId: d.destinationId
    });
  }

  async createDestination(d: {
    organization: Organization;
    auditScope: AuditScope;
    input: {
      provider: DestinationProvider;
      name: string;
      description?: string | null;
      status?: DestinationStatus;
      config: Record<string, unknown>;
    };
  }) {
    let { telemetryExport } = await connect(d.organization);

    let destination = await telemetryExport.destination.create({
      organizationId: d.organization.id,
      ...d.input
    });

    await Fabric.fire('organization.telemetry_export.destination.created:after', {
      organization: d.organization,
      auditScope: d.auditScope,
      destination: toAuditDestination(destination)
    });

    return destination;
  }

  async updateDestination(d: {
    organization: Organization;
    auditScope: AuditScope;
    destinationId: string;
    input: {
      name?: string;
      description?: string | null;
      status?: DestinationStatus;
      config?: Record<string, unknown>;
    };
  }) {
    let { telemetryExport } = await connect(d.organization);

    let previous = await telemetryExport.destination.get({
      organizationId: d.organization.id,
      destinationId: d.destinationId
    });
    let destination = await telemetryExport.destination.update({
      organizationId: d.organization.id,
      destinationId: d.destinationId,
      ...d.input
    });

    await Fabric.fire('organization.telemetry_export.destination.updated:after', {
      organization: d.organization,
      auditScope: d.auditScope,
      destination: toAuditDestination(destination),
      previousDestination: toAuditDestination(previous)
    });

    return destination;
  }

  async deleteDestination(d: {
    organization: Organization;
    auditScope: AuditScope;
    destinationId: string;
  }) {
    let { telemetryExport } = await connect(d.organization);

    let destination = await telemetryExport.destination.delete({
      organizationId: d.organization.id,
      destinationId: d.destinationId
    });

    await Fabric.fire('organization.telemetry_export.destination.deleted:after', {
      organization: d.organization,
      auditScope: d.auditScope,
      destination: toAuditDestination(destination)
    });

    return destination;
  }

  async resumeDestination(d: {
    organization: Organization;
    auditScope: AuditScope;
    destinationId: string;
  }) {
    let { telemetryExport } = await connect(d.organization);

    let destination = await telemetryExport.destination.resume({
      organizationId: d.organization.id,
      destinationId: d.destinationId
    });

    await Fabric.fire('organization.telemetry_export.destination.resumed:after', {
      organization: d.organization,
      auditScope: d.auditScope,
      destination: toAuditDestination(destination)
    });

    return destination;
  }

  async testDestination(d: { organization: Organization; destinationId: string }) {
    let { telemetryExport } = await connect(d.organization);

    return await telemetryExport.destination.test({
      organizationId: d.organization.id,
      destinationId: d.destinationId
    });
  }

  async listDestinationEvents(d: {
    organization: Organization;
    destinationId: string;
    limit?: number;
    before?: string;
  }) {
    let { telemetryExport } = await connect(d.organization);

    return await telemetryExport.destination.listEvents({
      organizationId: d.organization.id,
      destinationId: d.destinationId,
      limit: d.limit,
      before: d.before
    });
  }
}

export let telemetryExportDestinationService = Service.create(
  'telemetryExportDestinationService',
  () => new TelemetryExportDestinationServiceImpl()
).build();
