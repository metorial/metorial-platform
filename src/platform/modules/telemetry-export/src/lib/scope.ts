import type { Instance, Organization, Project } from '@metorial/db';
import type { TelemetryExport } from './client';

// Telemetry export organizations, projects and instances use the core ids as refs.
export let upsertOrganizationScope = async (d: {
  telemetryExport: TelemetryExport;
  organization: Pick<Organization, 'id' | 'name'>;
}) =>
  await d.telemetryExport.scope.upsertOrganization({
    ref: d.organization.id,
    name: d.organization.name
  });

export let upsertProjectScope = async (d: {
  telemetryExport: TelemetryExport;
  organization: Pick<Organization, 'id' | 'name'>;
  project: Pick<Project, 'id' | 'name'>;
}) => {
  await upsertOrganizationScope(d);

  return await d.telemetryExport.scope.upsertProject({
    organizationId: d.organization.id,
    ref: d.project.id,
    name: d.project.name
  });
};

export let upsertInstanceScope = async (d: {
  telemetryExport: TelemetryExport;
  organization: Pick<Organization, 'id' | 'name'>;
  project: Pick<Project, 'id' | 'name'>;
  instance: Pick<Instance, 'id' | 'name'>;
}) => {
  await upsertProjectScope(d);

  return await d.telemetryExport.scope.upsertInstance({
    organizationId: d.organization.id,
    projectRef: d.project.id,
    ref: d.instance.id,
    name: d.instance.name
  });
};
