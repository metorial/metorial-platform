import { db as subspaceDb } from '@metorial-subspace/db';
import { deleteAuxTenants } from '@metorial-subspace/module-tenant';
import { defineDeletionHandler } from '../definitions/handler';
import { getDeletionScope } from '../lib/scope';

export let integrationsAuxDeletionHandler = defineDeletionHandler({
  key: 'integrations.aux',
  scopes: ['organization', 'project'],
  stages: ['purge'],
  run: async ({ deletion, cursor }) => {
    let scope = await getDeletionScope(deletion);
    let afterOid = (cursor as { tenantOid?: string } | null)?.tenantOid;

    let tenant = await subspaceDb.tenant.findFirst({
      where: {
        projectOid: { in: scope.projectOids },
        oid: afterOid ? { gt: BigInt(afterOid) } : undefined
      },
      orderBy: { oid: 'asc' }
    });
    if (!tenant) return { hasMore: false };

    let status = await deleteAuxTenants(tenant);
    if (status === 'deleting') {
      return {
        hasMore: true,
        waiting: true,
        cursor: afterOid ? { tenantOid: afterOid } : null
      };
    }

    return { hasMore: true, cursor: { tenantOid: tenant.oid.toString() }, deleted: 1 };
  }
});
