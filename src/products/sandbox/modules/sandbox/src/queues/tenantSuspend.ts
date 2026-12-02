import { db } from '@metorial/db';
import { combineQueueProcessors, createQueue } from '@metorial/queue';
import { ignoreNotFound } from '../lib/ignoreNotFound';
import { getRegional, sandboxTenantInclude } from '../lib/regional';

let PAGE_SIZE = 100;

type TenantSuspendInput = {
  organizationId?: string;
  projectId?: string;
  suspended: boolean;
  cursor?: string;
};

let tenantSuspendQueue = createQueue<TenantSuspendInput>({
  name: 'sbx/tenant/suspend',
  workerOpts: { concurrency: 2, limiter: { max: 5, duration: 1000 } }
});

export let suspendSandboxTenants = async (
  scope: { organizationId: string } | { projectId: string },
  suspended: boolean
) => {
  await tenantSuspendQueue.add({ ...scope, suspended });
};

let tenantSuspendProcessor = tenantSuspendQueue.process(async data => {
  let tenants = await db.sandboxTenant.findMany({
    where: {
      organization: {
        ...(data.organizationId ? { id: data.organizationId } : {}),
        ...(data.suspended ? {} : { status: 'active' as const })
      },
      project: {
        ...(data.projectId ? { id: data.projectId } : {}),
        ...(data.suspended ? {} : { status: 'active' as const })
      },
      ...(data.cursor ? { oid: { gt: BigInt(data.cursor) } } : {})
    },
    orderBy: { oid: 'asc' },
    take: PAGE_SIZE,
    include: sandboxTenantInclude
  });

  for (let tenant of tenants) {
    let { genesis, tenantId } = getRegional(tenant);
    await ignoreNotFound(
      data.suspended
        ? genesis.tenant.suspend({ tenantId, reason: 'resource_deletion' })
        : genesis.tenant.resume({ tenantId })
    );
  }

  if (tenants.length === PAGE_SIZE) {
    await tenantSuspendQueue.add({
      ...data,
      cursor: tenants[tenants.length - 1]!.oid.toString()
    });
  }
});

export let tenantSuspendProcessors = combineQueueProcessors([tenantSuspendProcessor]);
