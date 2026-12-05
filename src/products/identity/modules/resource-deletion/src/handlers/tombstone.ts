import { metorialResourceService } from '@metorial-subspace/module-tenant';
import { createSystemAuditScope } from '@metorial/audit-scope';
import { db } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { defineDeletionHandler } from '../definitions/handler';
import { getDeletionTarget } from '../lib/scope';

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
      job: 'resource_deletion_tombstone',
      metadata: { resourceDeletionId: deletion.id }
    });

    let target = getDeletionTarget(deletion);
    let instanceWhere =
      target.type === 'instance'
        ? { oid: target.instanceOid }
        : target.type === 'project'
          ? { projectOid: target.projectOid }
          : {};

    let instances = await db.instance.findMany({
      where: { ...instanceWhere, organizationOid: target.organizationOid, purgedAt: null },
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

    if (target.type === 'instance') return { hasMore: false };

    let projects = await db.project.findMany({
      where: {
        ...(target.type === 'project' ? { oid: target.projectOid } : {}),
        organizationOid: target.organizationOid,
        purgedAt: null
      }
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

    if (target.type === 'project') return { hasMore: false };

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
