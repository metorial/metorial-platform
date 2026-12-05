import { db } from '@metorial/db';
import { createQueue } from '@metorial/queue';
import { getTelemetryExport, ignoreNotFound } from '../lib/client';
import {
  upsertInstanceScope,
  upsertOrganizationScope,
  upsertProjectScope
} from '../lib/scope';

export type ScopeSyncTarget = { type: 'organization' | 'project' | 'instance'; id: string };

export let syncScopeQueue = createQueue<ScopeSyncTarget>({
  name: 'telemetry-export/sync/scope',
  workerOpts: { concurrency: 5, limiter: { max: 10, duration: 1000 } }
});

export let syncScope = async (data: ScopeSyncTarget) => {
  let telemetryExport = getTelemetryExport();
  if (!telemetryExport) return;

  if (data.type == 'organization') {
    let organization = await db.organization.findUnique({ where: { id: data.id } });
    if (!organization) return;

    if (organization.status != 'active') {
      await ignoreNotFound(
        telemetryExport.scope.archiveOrganization({ organizationId: organization.id })
      );
      return;
    }

    await upsertOrganizationScope({ telemetryExport, organization });
    return;
  }

  if (data.type == 'project') {
    let project = await db.project.findUnique({
      where: { id: data.id },
      include: { organization: true }
    });
    if (!project) return;

    let { organization } = project;

    if (project.status != 'active' || organization.status != 'active') {
      await ignoreNotFound(
        telemetryExport.scope.archiveProject({
          organizationId: organization.id,
          projectId: project.id
        })
      );
      return;
    }

    await upsertProjectScope({ telemetryExport, organization, project });
    return;
  }

  let instance = await db.instance.findUnique({
    where: { id: data.id },
    include: { organization: true, project: true }
  });
  if (!instance) return;

  let { organization, project } = instance;

  if (
    instance.status != 'active' ||
    project.status != 'active' ||
    organization.status != 'active'
  ) {
    await ignoreNotFound(
      telemetryExport.scope.archiveInstance({
        organizationId: organization.id,
        instanceId: instance.id
      })
    );
    return;
  }

  await upsertInstanceScope({ telemetryExport, organization, project, instance });
};

export let syncScopeQueueProcessor = syncScopeQueue.process(syncScope);
