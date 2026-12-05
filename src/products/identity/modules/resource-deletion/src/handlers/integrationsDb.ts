import { assertPurgeCascadeInScope } from '@metorial/db-purge';
import { defineDeletionHandler } from '../definitions/handler';
import { purgeGraph as integrationsGraph } from '../generated/integrationsPurgeGraph';
import { integrationsPlans } from '../lib/plans';
import { getDeletionScope } from '../lib/scope';

export let assertFinalCascadeInScope = (
  client: unknown,
  doomed: Record<'Environment' | 'Tenant' | 'Instance' | 'Project', bigint[]>
) => assertPurgeCascadeInScope({ client, graph: integrationsGraph, doomed });

export let integrationsDbDeletionHandler = defineDeletionHandler({
  key: 'integrations.db',
  scopes: ['organization', 'project', 'instance'],
  stages: ['purge', 'finalize'],
  after: ['core.db', 'integrations.aux'],
  run: async ({ deletion, cursor }) => {
    let scope = await getDeletionScope(deletion);
    let { tenantDeletionService } = await import('@metorial-subspace/module-tenant');

    return tenantDeletionService.purgePage({
      ...scope,
      organizationOid:
        deletion.resourceType === 'organization' ? deletion.organizationOid : null,
      graph: integrationsGraph,
      plans: integrationsPlans,
      cursor
    });
  }
});
