import { expectServiceError, uniqueId } from '@metorial/e2e';
import { describe, expect, it } from 'vitest';
import { telemetryExport } from './support/client';
import { createTenant } from './support/fixtures';

describe('telemetry-export scope api', () => {
  it('upserts an organization with the core id as its id', async () => {
    let ref = uniqueId('org');

    let created = await telemetryExport.scope.upsertOrganization({ ref, name: 'First' });
    expect(created).toMatchObject({
      object: 'telemetry_export#organization',
      id: ref,
      name: 'First',
      archivedAt: null
    });

    let updated = await telemetryExport.scope.upsertOrganization({ ref, name: 'Second' });
    expect(updated.id).toBe(ref);
    expect(updated.name).toBe('Second');
  });

  it('upserts projects and instances under their organization', async () => {
    let tenant = await createTenant();

    expect(tenant.project).toMatchObject({
      object: 'telemetry_export#project',
      archivedAt: null
    });
    expect(tenant.instance).toMatchObject({
      object: 'telemetry_export#instance',
      archivedAt: null
    });

    let renamed = await telemetryExport.scope.upsertInstance({
      organizationId: tenant.organizationId,
      projectRef: tenant.project.id,
      ref: tenant.instance.id,
      name: 'Renamed'
    });
    expect(renamed.id).toBe(tenant.instance.id);
    expect(renamed.name).toBe('Renamed');
  });

  it('archives and restores scopes', async () => {
    let tenant = await createTenant();

    let instance = await telemetryExport.scope.archiveInstance({
      organizationId: tenant.organizationId,
      instanceId: tenant.instance.id
    });
    expect(instance.archivedAt).toBeTruthy();

    let project = await telemetryExport.scope.archiveProject({
      organizationId: tenant.organizationId,
      projectId: tenant.project.id
    });
    expect(project.archivedAt).toBeTruthy();

    let organization = await telemetryExport.scope.archiveOrganization({
      organizationId: tenant.organizationId
    });
    expect(organization.archivedAt).toBeTruthy();

    let restored = await telemetryExport.scope.upsertOrganization({
      ref: tenant.organizationId
    });
    expect(restored.archivedAt).toBeNull();
  });

  it('refuses an instance under an archived or unknown project', async () => {
    let tenant = await createTenant();

    await telemetryExport.scope.archiveProject({
      organizationId: tenant.organizationId,
      projectId: tenant.project.id
    });

    await expectServiceError(
      telemetryExport.scope.upsertInstance({
        organizationId: tenant.organizationId,
        projectRef: tenant.project.id,
        ref: uniqueId('inst')
      }),
      'not_found'
    );

    await expectServiceError(
      telemetryExport.scope.upsertInstance({
        organizationId: tenant.organizationId,
        projectRef: uniqueId('missing'),
        ref: uniqueId('inst')
      }),
      'not_found'
    );
  });

  it('keeps project and instance refs owned by their organization', async () => {
    let first = await createTenant();
    let second = await createTenant();

    await expectServiceError(
      telemetryExport.scope.upsertProject({
        organizationId: second.organizationId,
        ref: first.project.id
      }),
      'conflict'
    );

    await expectServiceError(
      telemetryExport.scope.upsertInstance({
        organizationId: second.organizationId,
        projectRef: second.project.id,
        ref: first.instance.id
      }),
      'conflict'
    );

    await expectServiceError(
      telemetryExport.scope.archiveProject({
        organizationId: second.organizationId,
        projectId: first.project.id
      }),
      'not_found'
    );

    await expectServiceError(
      telemetryExport.scope.archiveInstance({
        organizationId: second.organizationId,
        instanceId: first.instance.id
      }),
      'not_found'
    );
  });

  it('rejects an unknown organization', async () => {
    await expectServiceError(
      telemetryExport.destination.list({ organizationId: uniqueId('missing') }),
      'not_found'
    );
  });
});
