import { db, type ResourceDeletion } from '@metorial/db';

let isOid = (value: unknown): value is bigint => typeof value === 'bigint' && value > 0n;

let invalid = (deletion: ResourceDeletion, reason: string) =>
  new Error(`resource-deletion: deletion ${deletion.id} ${reason}`);

// Every purge filter is built from these ids. A missing id must never reach a where clause:
// Prisma drops `undefined` filters, which would widen the purge to every row in the table.
export let getDeletionTarget = (deletion: ResourceDeletion) => {
  if (!isOid(deletion.organizationOid)) throw invalid(deletion, 'has no organization');

  if (deletion.resourceType === 'instance') {
    if (!isOid(deletion.instanceOid)) throw invalid(deletion, 'has no instance');
    return {
      type: 'instance' as const,
      organizationOid: deletion.organizationOid,
      instanceOid: deletion.instanceOid
    };
  }

  if (deletion.resourceType === 'project') {
    if (!isOid(deletion.projectOid)) throw invalid(deletion, 'has no project');
    return {
      type: 'project' as const,
      organizationOid: deletion.organizationOid,
      projectOid: deletion.projectOid
    };
  }

  if (deletion.resourceType === 'organization') {
    return { type: 'organization' as const, organizationOid: deletion.organizationOid };
  }

  throw invalid(deletion, `has unknown resource type ${String(deletion.resourceType)}`);
};

export let getDeletionScope = async (deletion: ResourceDeletion) => {
  let target = getDeletionTarget(deletion);

  if (target.type === 'instance') {
    let instance = await db.instance.findFirst({
      where: { oid: target.instanceOid, organizationOid: target.organizationOid },
      select: { oid: true }
    });
    if (!instance) throw invalid(deletion, 'targets an instance outside its organization');
    return { instanceOids: [instance.oid], projectOids: [] as bigint[] };
  }

  if (target.type === 'project') {
    let project = await db.project.findFirst({
      where: { oid: target.projectOid, organizationOid: target.organizationOid },
      select: { oid: true }
    });
    if (!project) throw invalid(deletion, 'targets a project outside its organization');
  }

  let projects =
    target.type === 'project'
      ? [{ oid: target.projectOid }]
      : await db.project.findMany({
          where: { organizationOid: target.organizationOid },
          select: { oid: true },
          orderBy: { oid: 'asc' }
        });

  let instances = await db.instance.findMany({
    where:
      target.type === 'project'
        ? { projectOid: target.projectOid, organizationOid: target.organizationOid }
        : { organizationOid: target.organizationOid },
    select: { oid: true },
    orderBy: { oid: 'asc' }
  });

  return {
    instanceOids: instances.map(instance => instance.oid),
    projectOids: projects.map(project => project.oid)
  };
};
