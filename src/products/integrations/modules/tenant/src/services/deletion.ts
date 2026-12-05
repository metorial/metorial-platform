import { Service } from '@lowerdeck/service';
import {
  assertPurgeCascadeInScope,
  runPurgeRoots,
  type PurgeGraph,
  type PurgePlan,
  type PurgeRoot
} from '@metorial/db-purge';
import { db, withTransaction } from '@metorial-subspace/db';

let planRoot = (plan: PurgePlan, oid: bigint): PurgeRoot => ({
  kind: 'plan',
  client: db,
  plan,
  oid
});

class TenantDeletionServiceImpl {
  async findNextTenant(d: { projectOids: bigint[]; afterOid?: bigint }) {
    return db.tenant.findFirst({
      where: {
        projectOid: { in: d.projectOids },
        oid: d.afterOid == null ? undefined : { gt: d.afterOid }
      },
      orderBy: { oid: 'asc' }
    });
  }

  async listTenantIds(d: { projectOids: bigint[] }) {
    if (!d.projectOids.length) return [];

    let tenants = await db.tenant.findMany({
      where: { projectOid: { in: d.projectOids } },
      select: { id: true },
      orderBy: { oid: 'asc' }
    });

    return tenants.map(tenant => tenant.id);
  }

  async purgePage(d: {
    instanceOids: bigint[];
    projectOids: bigint[];
    organizationOid: bigint | null;
    cursor: Record<string, unknown> | null;
    graph: PurgeGraph;
    plans: Record<
      'environment' | 'instance' | 'tenant' | 'project' | 'organization',
      PurgePlan
    >;
  }) {
    let [environments, tenants] = await Promise.all([
      db.environment.findMany({
        where: { instanceOid: { in: d.instanceOids } },
        select: { oid: true },
        orderBy: { oid: 'asc' }
      }),
      db.tenant.findMany({
        where: { projectOid: { in: d.projectOids } },
        select: { oid: true },
        orderBy: { oid: 'asc' }
      })
    ]);

    let roots: PurgeRoot[] = [
      ...environments.map(environment => planRoot(d.plans.environment, environment.oid)),
      ...d.instanceOids.map(oid => planRoot(d.plans.instance, oid)),
      ...tenants.map(tenant => planRoot(d.plans.tenant, tenant.oid)),
      ...d.projectOids.map(oid => planRoot(d.plans.project, oid))
    ];

    if (d.organizationOid != null) {
      roots.push(planRoot(d.plans.organization, d.organizationOid));
    }

    roots.push({
      kind: 'custom',
      run: async () =>
        withTransaction(async () => {
          let environmentOids = environments.map(environment => environment.oid);
          let tenantOids = tenants.map(tenant => tenant.oid);

          await assertPurgeCascadeInScope({
            client: db,
            graph: d.graph,
            doomed: {
              Environment: environmentOids,
              Tenant: tenantOids,
              Instance: d.instanceOids,
              Project: d.projectOids
            }
          });

          let deletedEnvironments = await db.environment.deleteMany({
            where: { oid: { in: environmentOids } }
          });
          let deletedTenants = await db.tenant.deleteMany({
            where: { oid: { in: tenantOids } }
          });

          return { deleted: deletedEnvironments.count + deletedTenants.count, hasMore: false };
        })
    });

    return runPurgeRoots(roots, d.cursor);
  }
}

export let tenantDeletionService = Service.create(
  'tenantDeletionService',
  () => new TenantDeletionServiceImpl()
).build();
