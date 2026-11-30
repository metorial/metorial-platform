import { db, type ResourceDeletion } from '@metorial/db';

export let getDeletionScope = async (deletion: ResourceDeletion) => {
  if (deletion.resourceType === 'instance') {
    return { instanceOids: [deletion.instanceOid!], projectOids: [] as bigint[] };
  }

  let projects =
    deletion.resourceType === 'project'
      ? [{ oid: deletion.projectOid! }]
      : await db.project.findMany({
          where: { organizationOid: deletion.organizationOid },
          select: { oid: true },
          orderBy: { oid: 'asc' }
        });

  let instances = await db.instance.findMany({
    where:
      deletion.resourceType === 'project'
        ? { projectOid: deletion.projectOid! }
        : { organizationOid: deletion.organizationOid },
    select: { oid: true },
    orderBy: { oid: 'asc' }
  });

  return {
    instanceOids: instances.map(instance => instance.oid),
    projectOids: projects.map(project => project.oid)
  };
};
