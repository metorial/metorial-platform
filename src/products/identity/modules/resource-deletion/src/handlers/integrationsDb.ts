import { db as subspaceDb } from '@metorial-subspace/db';
import { defineDeletionHandler } from '../definitions/handler';
import { integrationsPlans } from '../lib/plans';
import { runPurgeRoots, type PurgeRoot } from '../lib/purgeRoots';
import { getDeletionScope } from '../lib/scope';

let planRoot = (
  plan: (typeof integrationsPlans)[keyof typeof integrationsPlans],
  oid: bigint
) => ({
  kind: 'plan' as const,
  client: subspaceDb,
  plan,
  oid
});

export let integrationsDbDeletionHandler = defineDeletionHandler({
  key: 'integrations.db',
  scopes: ['organization', 'project', 'instance'],
  stages: ['purge', 'finalize'],
  after: ['core.db', 'integrations.aux'],
  run: async ({ deletion, cursor }) => {
    let scope = await getDeletionScope(deletion);

    let [environments, tenants] = await Promise.all([
      subspaceDb.environment.findMany({
        where: { instanceOid: { in: scope.instanceOids } },
        select: { oid: true },
        orderBy: { oid: 'asc' }
      }),
      subspaceDb.tenant.findMany({
        where: { projectOid: { in: scope.projectOids } },
        select: { oid: true },
        orderBy: { oid: 'asc' }
      })
    ]);

    let roots: PurgeRoot[] = [
      ...environments.map(environment =>
        planRoot(integrationsPlans.environment, environment.oid)
      ),
      ...scope.instanceOids.map(oid => planRoot(integrationsPlans.instance, oid)),
      ...tenants.map(tenant => planRoot(integrationsPlans.tenant, tenant.oid)),
      ...scope.projectOids.map(oid => planRoot(integrationsPlans.project, oid))
    ];

    if (deletion.resourceType === 'organization') {
      roots.push(planRoot(integrationsPlans.organization, deletion.organizationOid));
    }

    roots.push({
      kind: 'custom',
      run: async () => {
        let deletedEnvironments = await subspaceDb.environment.deleteMany({
          where: { oid: { in: environments.map(environment => environment.oid) } }
        });
        let deletedTenants = await subspaceDb.tenant.deleteMany({
          where: { oid: { in: tenants.map(tenant => tenant.oid) } }
        });

        return { deleted: deletedEnvironments.count + deletedTenants.count, hasMore: false };
      }
    });

    return runPurgeRoots(roots, cursor);
  }
});
