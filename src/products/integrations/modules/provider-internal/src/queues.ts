import { createBackfillWatchdog } from '@lowerdeck/backfill';
import { combineQueueProcessors } from '@lowerdeck/queue';
import { cleanupCron } from './cron/cleanup';
import { deploymentConfigPairQueues } from './queues/deploymentConfigPair';
import { lifecycleQueues } from './queues/lifecycle';
import { listingQueues } from './queues/listing';
import { env } from './env';
import { deprecateDockerProviderBackfill, reconcilerQueues } from './queues/reconciler';
import { searchQueues } from './queues/search';
import { versionFederationQueues, versionSubspaceQueues } from './queues/version';

let providerInternalBackfillWatchdog = createBackfillWatchdog({
  name: 'sub/pint/backfill/watchdog',
  redisUrl: env.service.REDIS_URL,
  backfills: [deprecateDockerProviderBackfill]
});

export let providerInternalSubspaceQueueProcessor = combineQueueProcessors([
  lifecycleQueues,
  deploymentConfigPairQueues,
  versionSubspaceQueues
]);

export let providerInternalFederationQueueProcessor = combineQueueProcessors([
  listingQueues,
  cleanupCron,
  versionFederationQueues,
  searchQueues,
  reconcilerQueues,
  providerInternalBackfillWatchdog
]);

export let providerInternalQueueProcessor = combineQueueProcessors([
  providerInternalSubspaceQueueProcessor,
  providerInternalFederationQueueProcessor
]);
