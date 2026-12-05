import type {
  IntegrationInstance,
  IntegrationInstanceOrigin,
  IntegrationInstancePurpose
} from '@metorial-subspace/db';
import type { OrganizationActor } from '@metorial/db';

export type IntegrationInstanceProvenance = {
  purpose?: IntegrationInstancePurpose;
  origin?: IntegrationInstanceOrigin | null;
  originPortalId?: string | null;
  createdByActorOid?: bigint | null;
};

export let getIntegrationInstanceOriginForActor = (
  organizationActor: Pick<OrganizationActor, 'type'> | undefined
): IntegrationInstanceOrigin | undefined => {
  if (!organizationActor) return undefined;
  if (organizationActor.type === 'member') return 'dashboard';
  if (organizationActor.type === 'consumer_profile') return 'portal';
  if (organizationActor.type === 'system') return 'system';
  return 'api';
};

// The legacy flags are dual-written until 10-legacy-cleanup; checking both keeps rows that the
// purpose backfill hasn't reached yet classified correctly.
export let isMagicMcpBackingInstance = (
  integrationInstance: Pick<IntegrationInstance, 'purpose' | 'isMagicMcpBacking'>
) =>
  integrationInstance.purpose === 'magic_mcp_backing' || integrationInstance.isMagicMcpBacking;

export let isAdapterBackingInstance = (
  integrationInstance: Pick<IntegrationInstance, 'purpose' | 'isAdapterBacking'>
) => integrationInstance.purpose === 'adapter_backing' || integrationInstance.isAdapterBacking;

export let backingInstancesWhere = (d: {
  includeMagicMcpBackings?: boolean;
  includeAdapterBackings?: boolean;
}) => {
  let excludedPurposes: IntegrationInstancePurpose[] = [
    ...(d.includeMagicMcpBackings ? [] : (['magic_mcp_backing'] as const)),
    ...(d.includeAdapterBackings ? [] : (['adapter_backing'] as const))
  ];

  return {
    isMagicMcpBacking: d.includeMagicMcpBackings ? undefined : false,
    isAdapterBacking: d.includeAdapterBackings ? undefined : false,
    purpose: excludedPurposes.length ? { notIn: excludedPurposes } : undefined
  };
};
