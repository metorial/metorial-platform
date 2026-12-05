import { combineQueueProcessors } from '@lowerdeck/queue';
import { auxTenantLifecycleQueueProcessor } from './queues/auxTenantLifecycle';
import { retentionQueues } from './queues/retention';
import { terminateScopeQueueProcessor } from './queues/terminateScope';

export let tenantSubspaceQueueProcessors = combineQueueProcessors([
  terminateScopeQueueProcessor,
  auxTenantLifecycleQueueProcessor
]);

export let tenantFederationQueueProcessors = combineQueueProcessors([retentionQueues]);

export let tenantQueueProcessors = combineQueueProcessors([
  tenantSubspaceQueueProcessors,
  tenantFederationQueueProcessors
]);
