import { db as subspaceDb } from '@metorial-subspace/db';
import { defineDeletionHandler } from '../definitions/handler';
import { purgeGraph as integrationsGraph } from '../generated/integrationsPurgeGraph';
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

type Delegate = { findFirst: (args: Record<string, unknown>) => Promise<unknown> };

// Deleting environments and tenants cascades in the database to their instance and project
// mirrors, and from there to anything still hanging off those. By now the plans have purged all
// of it, so any cascading row left over belongs to someone else (or is shared) and must survive:
// refuse to run the delete instead.
export let assertFinalCascadeInScope = async (
  client: unknown,
  doomed: Record<'Environment' | 'Tenant' | 'Instance' | 'Project', bigint[]>
) => {
  let doomedOids = doomed as Record<string, bigint[] | undefined>;

  for (let model of Object.values(integrationsGraph)) {
    for (let relation of model.relations) {
      let targets = doomedOids[relation.target];
      if (!targets?.length || relation.onDelete !== 'Cascade') continue;
      if (relation.fields.length !== 1 || relation.references[0] !== 'oid') {
        throw new Error(
          `resource-deletion: cannot check cascade ${model.name}.${relation.field} into ${relation.target}`
        );
      }

      let own = doomedOids[model.name];
      let delegate = (client as Record<string, Delegate>)[model.delegate]!;
      let stray = await delegate.findFirst({
        where: {
          [relation.fields[0]!]: { in: targets },
          ...(own ? { oid: { notIn: own } } : {})
        },
        select: Object.fromEntries(model.idFields.map(field => [field, true]))
      });

      if (stray) {
        throw new Error(
          `resource-deletion: deleting ${relation.target} rows would cascade into ${model.name} rows (via ${model.name}.${relation.field}) that are outside the deletion`
        );
      }
    }
  }
};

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
        await assertFinalCascadeInScope(subspaceDb, {
          Environment: environments.map(environment => environment.oid),
          Tenant: tenants.map(tenant => tenant.oid),
          Instance: scope.instanceOids,
          Project: scope.projectOids
        });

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
