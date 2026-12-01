import { Service } from '@lowerdeck/service';
import { db } from '@mtsrc/ai-gateway-db';
import {
  instanceService,
  organizationService,
  projectService
} from '@mtsrc/ai-gateway-module-scope';
import { eraseScopeJob, erasureSubjectId } from '../queues/eraseScope';

export type ScopeErasureStatus = 'deleting' | 'deleted';

let findOrganization = (organizationId: string) =>
  db.organization.findFirst({
    where: { OR: [{ id: organizationId }, { ref: organizationId }] }
  });

// Every erase is idempotent: callers poll it until it reports `deleted`, and a scope that is
// already gone (or never existed) reports `deleted` straight away.
class ScopeErasureServiceImpl {
  async eraseOrganization(d: {
    organizationId: string;
  }): Promise<{ status: ScopeErasureStatus }> {
    let organization = await findOrganization(d.organizationId);
    if (!organization) return { status: 'deleted' };

    organization = await organizationService.markOrganizationErasing({ organization });
    await eraseScopeJob.start(erasureSubjectId('organization', organization.id));

    return { status: 'deleting' };
  }

  async eraseProject(d: {
    organizationId: string;
    projectId: string;
  }): Promise<{ status: ScopeErasureStatus }> {
    let organization = await findOrganization(d.organizationId);
    if (!organization) return { status: 'deleted' };

    let project = await db.project.findFirst({
      where: {
        OR: [{ id: d.projectId }, { ref: d.projectId }],
        organizationOid: organization.oid
      }
    });
    if (!project) return { status: 'deleted' };

    project = await projectService.markProjectErasing({ organization, project });
    await eraseScopeJob.start(erasureSubjectId('project', project.id));

    return { status: 'deleting' };
  }

  async eraseInstance(d: {
    organizationId: string;
    instanceId: string;
  }): Promise<{ status: ScopeErasureStatus }> {
    let organization = await findOrganization(d.organizationId);
    if (!organization) return { status: 'deleted' };

    let instance = await db.instance.findFirst({
      where: {
        OR: [{ id: d.instanceId }, { ref: d.instanceId }],
        organizationOid: organization.oid
      }
    });
    if (!instance) return { status: 'deleted' };

    await instanceService.markInstanceErasing({ organization, instance });
    await eraseScopeJob.start(erasureSubjectId('instance', instance.id));

    return { status: 'deleting' };
  }
}

export let scopeErasureService = Service.create(
  'scopeErasureService',
  () => new ScopeErasureServiceImpl()
).build();
