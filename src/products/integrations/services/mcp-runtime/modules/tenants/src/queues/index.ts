import { combineQueueProcessors } from '@lowerdeck/queue';
import {
  linkFunctionBayTenantSingleProcessor,
  linkFunctionBayTenantsCron,
  linkFunctionBayTenantsManyProcessor
} from './linkFunctionBayTenants';
import { tenantPurgeProcessors } from './purge';

export let tenantsQueues = combineQueueProcessors([
  linkFunctionBayTenantsCron,
  linkFunctionBayTenantsManyProcessor,
  linkFunctionBayTenantSingleProcessor,
  tenantPurgeProcessors
]);
