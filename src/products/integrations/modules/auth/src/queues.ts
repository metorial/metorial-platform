import { createBackfillWatchdog } from '@lowerdeck/backfill';
import { combineQueueProcessors } from '@lowerdeck/queue';
import { cronFederationQueues, cronSubspaceQueues } from './queues/cron';
import { deleteQueues } from './queues/delete';
import { lifecycleFederationQueues, lifecycleSubspaceQueues } from './queues/lifecycle';
import { env } from './env';
import {
  providerAuthConfigProfileBackfill,
  reconcileManagedCredentialProviderBackfill,
  reconcileQueues
} from './queues/reconcile';
import { searchQueues } from './queues/search';

export * from './queues/reconcile';

let authBackfillWatchdog = createBackfillWatchdog({
  name: 'sub/auth/backfill/watchdog',
  redisUrl: env.service.REDIS_URL,
  backfills: [reconcileManagedCredentialProviderBackfill, providerAuthConfigProfileBackfill]
});

export let authSubspaceQueueProcessor = combineQueueProcessors([
  lifecycleSubspaceQueues,
  cronSubspaceQueues
]);

export let authFederationQueueProcessor = combineQueueProcessors([
  lifecycleFederationQueues,
  cronFederationQueues,
  searchQueues,
  deleteQueues,
  reconcileQueues,
  authBackfillWatchdog
]);

export let authQueueProcessor = combineQueueProcessors([
  authSubspaceQueueProcessor,
  authFederationQueueProcessor
]);
