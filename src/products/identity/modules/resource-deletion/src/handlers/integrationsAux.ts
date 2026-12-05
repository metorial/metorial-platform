import { deleteAuxTenants, tenantDeletionService } from '@metorial-subspace/module-tenant';
import { defineDeletionHandler } from '../definitions/handler';
import { getDeletionScope } from '../lib/scope';

export let integrationsAuxDeletionHandler = defineDeletionHandler({
  key: 'integrations.aux',
  scopes: ['organization', 'project'],
  stages: ['purge'],
  run: async ({ deletion, cursor }) => {
    let scope = await getDeletionScope(deletion);
    let afterOid = (cursor as { tenantOid?: string } | null)?.tenantOid;

    let tenant = await tenantDeletionService.findNextTenant({
      projectOids: scope.projectOids,
      afterOid: afterOid ? BigInt(afterOid) : undefined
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
