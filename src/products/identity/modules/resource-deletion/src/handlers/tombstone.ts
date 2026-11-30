import { metorialResourceService } from '@metorial-subspace/module-tenant';
import { createSystemAuditScope } from '@metorial/audit-scope';
import { db } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { defineDeletionHandler } from '../definitions/handler';

let DELETED_NAME = '[deleted]';

let tombstoneData = (id: string) => ({
  name: DELETED_NAME,
  slug: `deleted-${id}`,
  previousSlugs: [],
  status: 'deleted' as const,
  purgedAt: new Date()
});

export let tombstoneDeletionHandler = defineDeletionHandler({
  key: 'core.tombstone',
  scopes: ['organization', 'project', 'instance'],
  stages: ['purge'],
  runLast: true,
  run: async ({ deletion, organization }) => {
    let auditScope = createSystemAuditScope({
      organization,
      job: 'resource_deletion.tombstone',
      metadata: { resourceDeletionId: deletion.id }
    });

    let instanceWhere =
      deletion.resourceType === 'instance'
        ? { oid: deletion.instanceOid! }
        : deletion.resourceType === 'project'
          ? { projectOid: deletion.projectOid! }
          : { organizationOid: deletion.organizationOid };

    let instances = await db.instance.findMany({
      where: { ...instanceWhere, purgedAt: null },
      include: { project: true }
    });

    for (let instance of instances) {
      let tombstoned = await db.instance.update({
        where: { oid: instance.oid },
        data: { ...tombstoneData(instance.id), oldSlug: null }
      });
      await metorialResourceService.syncInstance(tombstoned);
      await Fabric.fire('organization.project.instance.purged:after', {
        organization,
        project: instance.project,
        instance: tombstoned,
        auditScope
      });
    }

    if (deletion.resourceType === 'instance') return { hasMore: false };

    let projects = await db.project.findMany({
      where:
        deletion.resourceType === 'project'
          ? { oid: deletion.projectOid!, purgedAt: null }
          : { organizationOid: deletion.organizationOid, purgedAt: null }
    });

    for (let project of projects) {
      let tombstoned = await db.project.update({
        where: { oid: project.oid },
        data: tombstoneData(project.id)
      });
      await metorialResourceService.syncProject(tombstoned);
      await Fabric.fire('organization.project.purged:after', {
        organization,
        project: tombstoned,
        auditScope
      });
    }

    if (deletion.resourceType === 'project') return { hasMore: false };

    let tombstoned = await db.organization.update({
      where: { oid: organization.oid },
      data: {
        ...tombstoneData(organization.id),
        image: { type: 'default' },
        banReason: null
      }
    });
    await metorialResourceService.syncOrganization(tombstoned);
    await Fabric.fire('organization.purged:after', { organization: tombstoned, auditScope });

    return { hasMore: false };
  }
});
