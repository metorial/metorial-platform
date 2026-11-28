import { createBackfillWatchdog } from '@lowerdeck/backfill';
import { combineQueueProcessors } from '@lowerdeck/queue';
import { deleteQueues } from './queues/delete';
import { lifecycleFederationQueues, lifecycleSubspaceQueues } from './queues/lifecycle';
import { env } from './env';
import { ownerActorBackfills, ownerActorQueues } from './queues/ownerActor';
import { resourceOwnerBackfills, resourceOwnerQueues } from './queues/resourceOwner';
import { searchQueues } from './queues/search';

let integrationBackfillWatchdog = createBackfillWatchdog({
  name: 'sub/int/backfill/watchdog',
  redisUrl: env.service.REDIS_URL,
  backfills: [...ownerActorBackfills, ...resourceOwnerBackfills]
});

export let integrationSubspaceQueueProcessor = combineQueueProcessors([
  lifecycleSubspaceQueues
]);

export let integrationFederationQueueProcessor = combineQueueProcessors([
  lifecycleFederationQueues,
  searchQueues,
  deleteQueues,
  ownerActorQueues,
  resourceOwnerQueues,
  integrationBackfillWatchdog
]);

export let integrationQueueProcessor = combineQueueProcessors([
  integrationSubspaceQueueProcessor,
  integrationFederationQueueProcessor
]);
