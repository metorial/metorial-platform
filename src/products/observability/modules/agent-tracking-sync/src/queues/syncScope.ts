import { db } from '@metorial/db';
import { createQueue } from '@metorial/queue';
import { getAgentTracking, ignoreNotFound } from '../lib/client';
import { isAgentTrackingEnabledForOrganization } from '../lib/flag';
import { unlinkInstance, unlinkOrganizationTree, unlinkProject } from '../lib/links';
import { pushInstanceScope, pushOrganizationScope, pushProjectScope } from '../lib/scope';

export type ScopeSyncTarget = {
  type: 'organization' | 'project' | 'instance';
  id: string;
  revive?: boolean;
};

// A restored scope was archived and unlinked in the service, but its ingest credentials still
// live there, so it is pushed again without waiting for first use.
let reviveInstances = async (where: { organizationOid?: bigint; projectOid?: bigint }) => {
  let instances = await db.instance.findMany({
    where: {
      ...where,
      status: 'active',
      OR: [
        { agentTrackingIngestSources: { some: { status: 'active' } } },
        { agentTrackingIngestTokens: { some: { status: 'active' } } }
      ]
    },
    orderBy: { oid: 'asc' },
    take: 500,
    select: { id: true }
  });

  await syncScopeQueue.addMany(
    instances.map(instance => ({ type: 'instance' as const, id: instance.id, revive: true }))
  );
};

export let syncScopeQueue = createQueue<ScopeSyncTarget>({
  name: 'agent-tracking/sync/scope',
  workerOpts: { concurrency: 5, limiter: { max: 10, duration: 1000 } }
});

export let syncScopeQueueProcessor = syncScopeQueue.process(async data => {
  let agentTracking = getAgentTracking();
  if (!agentTracking) return;

  if (data.type == 'organization') {
    let organization = await db.organization.findUnique({ where: { id: data.id } });
    if (!organization) return;
    if (!(await isAgentTrackingEnabledForOrganization({ organization }))) return;

    if (organization.status != 'active') {
      await ignoreNotFound(
        agentTracking.organization.archive({ organizationId: organization.id })
      );
      await unlinkOrganizationTree(organization);
      return;
    }

    if (organization.agentTrackingLinkedAt || data.revive) {
      await pushOrganizationScope({ agentTracking, organization });
    }
    if (data.revive) await reviveInstances({ organizationOid: organization.oid });
    return;
  }

  if (data.type == 'project') {
    let project = await db.project.findUnique({
      where: { id: data.id },
      include: { organization: true }
    });
    if (!project) return;

    let { organization } = project;
    if (!(await isAgentTrackingEnabledForOrganization({ organization, project }))) return;

    if (project.status != 'active' || organization.status != 'active') {
      await ignoreNotFound(
        agentTracking.project.archive({
          organizationId: organization.id,
          projectId: project.id
        })
      );
      await unlinkProject(project);
      return;
    }

    if (project.agentTrackingLinkedAt || data.revive) {
      await pushProjectScope({ agentTracking, organization, project });
    }
    if (data.revive) await reviveInstances({ projectOid: project.oid });
    return;
  }

  let instance = await db.instance.findUnique({
    where: { id: data.id },
    include: { organization: true, project: true }
  });
  if (!instance) return;

  let { organization, project } = instance;
  if (!(await isAgentTrackingEnabledForOrganization({ organization, project }))) return;

  if (
    instance.status != 'active' ||
    project.status != 'active' ||
    organization.status != 'active'
  ) {
    await ignoreNotFound(
      agentTracking.instance.archive({
        organizationId: organization.id,
        instanceId: instance.id
      })
    );
    await unlinkInstance(instance);
    return;
  }

  if (instance.agentTrackingLinkedAt || data.revive) {
    await pushInstanceScope({ agentTracking, organization, project, instance });
  }
});
