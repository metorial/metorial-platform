import { combineQueueProcessors } from '@lowerdeck/queue';
import { providerAuthConfigProfileBackfill } from './authConfigProfile';
import {
  reconcileManagedCredentialProviderBackfill,
  reconcileManagedCredentialProviderSingleQueueProcessor
} from './managedCredentialProvider';
import {
  reconcileAllTenantsManagedBackingsQueueProcessor,
  reconcileTenantManagedBackingsQueueProcessor
} from './tenantManagedBackings';

export * from './authConfigProfile';
export * from './managedCredentialProvider';
export * from './tenantManagedBackings';

export let reconcileQueues = combineQueueProcessors([
  providerAuthConfigProfileBackfill.processor,
  reconcileManagedCredentialProviderBackfill.processor,
  reconcileManagedCredentialProviderSingleQueueProcessor,
  reconcileTenantManagedBackingsQueueProcessor,
  reconcileAllTenantsManagedBackingsQueueProcessor
]);
