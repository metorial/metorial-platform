import type { Tenant } from '../../prisma/generated/client';

export let callbacksEnabledTenantWhere = {
  disableCallbacks: false,
  status: 'active'
} as const;

export let areTenantCallbacksDisabled = (
  tenant: Pick<Tenant, 'disableCallbacks' | 'status'>
) => tenant.disableCallbacks || tenant.status !== 'active';
