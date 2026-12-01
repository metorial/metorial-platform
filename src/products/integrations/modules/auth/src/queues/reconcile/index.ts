import { combineQueueProcessors } from '@lowerdeck/queue';
import {
  reconcileManagedCredentialProviderBackfill,
  reconcileManagedCredentialProviderSingleQueueProcessor
} from './managedCredentialProvider';
import {
  reconcileAllTenantsManagedBackingsQueueProcessor,
  reconcileTenantManagedBackingsQueueProcessor
} from './tenantManagedBackings';

export * from './managedCredentialProvider';
export * from './tenantManagedBackings';

export let reconcileQueues = combineQueueProcessors([
  reconcileManagedCredentialProviderBackfill.processor,
  reconcileManagedCredentialProviderSingleQueueProcessor,
  reconcileTenantManagedBackingsQueueProcessor,
  reconcileAllTenantsManagedBackingsQueueProcessor
]);
