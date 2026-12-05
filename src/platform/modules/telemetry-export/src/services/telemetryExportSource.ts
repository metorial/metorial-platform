import { forbiddenError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import type { Organization } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { type BooleanFlagKey, flagService } from '@metorial/module-flags';
import {
  getExportSource,
  type SourceEntitlement,
  type SourceFilter,
  type SourceKind,
  type SourceStatus
} from '@mtsrc/telemetry-export-spec';
import { toAuditSource } from '../lib/audit';
import { requireTelemetryExport } from '../lib/client';
import { assertUsesTelemetryExport } from '../lib/mode';
import { upsertOrganizationScope } from '../lib/scope';

let entitlementFlags: Record<SourceEntitlement, BooleanFlagKey> = {
  audit_log_streams: 'paid-audit-log-streams',
  agent_tracking: 'agent-tracking-enabled',
  ai_gateway: 'paid-ai-gateway'
};

let connect = async (organization: Organization) => {
  assertUsesTelemetryExport(organization);

  let telemetryExport = requireTelemetryExport();
  await upsertOrganizationScope({ telemetryExport, organization });

  return { telemetryExport };
};

class TelemetryExportSourceServiceImpl {
  async listSources(d: { organization: Organization }) {
    let { telemetryExport } = await connect(d.organization);

    return await telemetryExport.source.list({ organizationId: d.organization.id });
  }

  async getSource(d: { organization: Organization; kind: SourceKind }) {
    let { telemetryExport } = await connect(d.organization);

    return await telemetryExport.source.get({
      organizationId: d.organization.id,
      kind: d.kind
    });
  }

  async updateSource(d: {
    organization: Organization;
    auditScope: AuditScope;
    kind: SourceKind;
    input: {
      status?: SourceStatus;
      filter?: SourceFilter;
      destinationIds?: string[];
    };
  }) {
    let { telemetryExport } = await connect(d.organization);

    if (d.input.status == 'active') {
      let entitled = await flagService.isFlagEnabledForScope({
        organization: d.organization,
        flag: entitlementFlags[getExportSource(d.kind).entitlement]
      });
      if (!entitled) {
        throw new ServiceError(
          forbiddenError({
            code: 'source_not_included_in_plan',
            message: 'Your plan does not include exporting this data.'
          })
        );
      }
    }

    let previous = await telemetryExport.source.get({
      organizationId: d.organization.id,
      kind: d.kind
    });
    let source = await telemetryExport.source.update({
      organizationId: d.organization.id,
      kind: d.kind,
      ...d.input
    });

    await Fabric.fire('organization.telemetry_export.source.updated:after', {
      organization: d.organization,
      auditScope: d.auditScope,
      source: toAuditSource(source),
      previousSource: toAuditSource(previous)
    });

    return source;
  }
}

export let telemetryExportSourceService = Service.create(
  'telemetryExportSourceService',
  () => new TelemetryExportSourceServiceImpl()
).build();
