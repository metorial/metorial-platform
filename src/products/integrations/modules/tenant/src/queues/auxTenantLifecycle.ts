import { createQueue } from '@lowerdeck/queue';
import { db } from '@metorial-subspace/db';
import { env } from '../env';
import { setAuxTenantsSuspended } from '../lib/auxTenants';

export type AuxTenantLifecycleInput = ({ organizationId: string } | { projectId: string }) & {
  suspended: boolean;
};

let auxTenantLifecycleQueue = createQueue<{ tenantOid: string; suspended: boolean }>({
  name: 'sub/ten/aux/lifecycle',
  redisUrl: env.service.REDIS_URL,
  workerOpts: { concurrency: 5 }
});

export let setTenantScopeSuspended = async (input: AuxTenantLifecycleInput) => {
  let projects = await db.project.findMany({
    where: {
      ...('projectId' in input
        ? { id: input.projectId }
        : { organization: { id: input.organizationId } }),
      ...(input.suspended ? {} : { status: 'active' as const })
    },
    select: { tenantOid: true }
  });

  await auxTenantLifecycleQueue.addMany(
    projects.map(project => ({
      tenantOid: project.tenantOid.toString(),
      suspended: input.suspended
    }))
  );
};

export let auxTenantLifecycleQueueProcessor = auxTenantLifecycleQueue.process(async data => {
  let tenant = await db.tenant.findUnique({ where: { oid: BigInt(data.tenantOid) } });
  if (!tenant) return;

  await setAuxTenantsSuspended(tenant, data.suspended);
});
