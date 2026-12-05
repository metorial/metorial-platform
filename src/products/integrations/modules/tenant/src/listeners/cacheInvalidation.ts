import { db as subspaceDb } from '@metorial-subspace/db';
import { addAwaitedAfterTransactionHook } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { metorialDb } from '../lib/metorialDb';
import { getProjectInternalTenantIdentifier } from '../lib/scopeIds';
import { clearTenantScopeCaches } from '../services/subspaceScope';

let pageSize = 500;

let clearTenantsByIdentifier = async (identifiers: string[]) => {
  if (!identifiers.length) return;

  let tenants = await subspaceDb.tenant.findMany({
    where: { identifier: { in: identifiers } },
    select: { id: true }
  });

  for (let tenant of tenants) await clearTenantScopeCaches(tenant.id);
};

let clearProjects = (projects: { oid: bigint }[]) =>
  addAwaitedAfterTransactionHook(async () => {
    await clearTenantsByIdentifier(projects.map(getProjectInternalTenantIdentifier)).catch(
      error => console.error('Subspace scope cache invalidation failed', error)
    );
  });

let clearOrganization = (organizationOid: bigint) =>
  addAwaitedAfterTransactionHook(async () => {
    try {
      let cursor: bigint | undefined;

      while (true) {
        let projects = await metorialDb.project.findMany({
          where: { organizationOid, oid: cursor ? { gt: cursor } : undefined },
          orderBy: { oid: 'asc' },
          take: pageSize,
          select: { oid: true }
        });
        if (!projects.length) return;

        await clearTenantsByIdentifier(projects.map(getProjectInternalTenantIdentifier));

        if (projects.length < pageSize) return;
        cursor = projects[projects.length - 1]!.oid;
      }
    } catch (error) {
      console.error('Subspace scope cache invalidation failed', error);
    }
  });

for (let event of [
  'organization.deleted:after',
  'organization.restored:after',
  'organization.banned:after',
  'organization.unbanned:after',
  'organization.purged:after'
] as const) {
  Fabric.listen(event, async ({ organization }) => clearOrganization(organization.oid));
}

for (let event of [
  'organization.project.deleted:after',
  'organization.project.restored:after',
  'organization.project.purged:after',
  'organization.project.instance.deleted:after',
  'organization.project.instance.restored:after',
  'organization.project.instance.purged:after'
] as const) {
  Fabric.listen(event, async ({ project }) => clearProjects([project]));
}
