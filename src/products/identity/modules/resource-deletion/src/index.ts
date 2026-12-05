import { combineQueueProcessors } from '@metorial/queue';
import { resourceDeletionDueProcessors } from './cron/due';
import './handlers';
import { resourceDeletionStepProcessor } from './queues/step';

export * from './definitions/handler';
export { runPurgeRoots, type PurgeRoot } from '@metorial/db-purge';
export * from './lib/scope';
export * from './services';

export let resourceDeletionQueueProcessor = combineQueueProcessors([
  resourceDeletionDueProcessors,
  resourceDeletionStepProcessor
]);
