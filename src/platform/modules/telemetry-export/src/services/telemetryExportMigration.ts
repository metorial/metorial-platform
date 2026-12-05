import { Service } from '@lowerdeck/service';
import type { Organization } from '@metorial/db';
import { demoteOrganization, migrateOrganization } from '../internal/migration';
import { getTelemetryExportMode } from '../lib/mode';

class TelemetryExportMigrationServiceImpl {
  getMode(d: { organization: Organization }) {
    return getTelemetryExportMode(d.organization);
  }

  async migrate(d: { organization: Organization }) {
    return await migrateOrganization({ organizationOid: d.organization.oid });
  }

  async demote(d: { organization: Organization }) {
    return await demoteOrganization({ organizationOid: d.organization.oid });
  }
}

export let telemetryExportMigrationService = Service.create(
  'telemetryExportMigrationService',
  () => new TelemetryExportMigrationServiceImpl()
).build();
