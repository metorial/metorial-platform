import { db, type Tenant } from '@metorial-subspace/db';
import { env } from '../env';

export type AuxTenantStatus = 'deleting' | 'deleted';

export let isTenantProjectAccessible = async (tenant: Pick<Tenant, 'oid'>) => {
  let project = await db.project.findFirst({
    where: { tenantOid: tenant.oid },
    select: { status: true, organization: { select: { status: true } } }
  });
  return !project || (project.status === 'active' && project.organization.status === 'active');
};

let getAuxClients = async () => ({
  slates: env.service.SLATES_HUB_URL
    ? (await import('@metorial-subspace/provider-slates')).slatesClient
    : null,
  shuttle: env.service.SHUTTLE_URL
    ? (await import('@metorial-subspace/provider-shuttle')).shuttleClient
    : null
});

export let setAuxTenantsSuspended = async (tenant: Tenant, suspended: boolean) => {
  let { slates, shuttle } = await getAuxClients();

  if (tenant.slateTenantId && slates) {
    let input = { tenantId: tenant.slateTenantId };
    await (suspended ? slates.tenant.suspend(input) : slates.tenant.resume(input));
  }
  if (tenant.shuttleTenantId && shuttle) {
    let input = { tenantId: tenant.shuttleTenantId };
    await (suspended ? shuttle.tenant.suspend(input) : shuttle.tenant.resume(input));
  }
  if (tenant.functionBayTenantId) {
    let { functionBay } = await import('@metorial-subspace/module-enclave/src/functionBay');
    let input = { tenantId: tenant.functionBayTenantId };
    await (suspended ? functionBay.tenant.suspend(input) : functionBay.tenant.resume(input));
  }
  if (tenant.originTenantId) {
    let { origin } = await import('@metorial-subspace/module-custom-provider/src/origin');
    let input = { tenantId: tenant.originTenantId };
    await (suspended ? origin.tenant.suspend(input) : origin.tenant.resume(input));
  }
};

export let deleteAuxTenants = async (tenant: Tenant): Promise<AuxTenantStatus> => {
  let { slates, shuttle } = await getAuxClients();
  let statuses: AuxTenantStatus[] = [];

  if (tenant.functionBayTenantId) {
    let { functionBay } = await import('@metorial-subspace/module-enclave/src/functionBay');
    statuses.push(
      (await functionBay.tenant.delete({ tenantId: tenant.functionBayTenantId })).status
    );
  }
  if (tenant.originTenantId) {
    let { origin } = await import('@metorial-subspace/module-custom-provider/src/origin');
    statuses.push((await origin.tenant.delete({ tenantId: tenant.originTenantId })).status);
  }

  if (tenant.slateTenantId && slates) {
    statuses.push((await slates.tenant.delete({ tenantId: tenant.slateTenantId })).status);
  }
  if (tenant.shuttleTenantId && shuttle) {
    statuses.push((await shuttle.tenant.delete({ tenantId: tenant.shuttleTenantId })).status);
  }

  return statuses.every(status => status === 'deleted') ? 'deleted' : 'deleting';
};
