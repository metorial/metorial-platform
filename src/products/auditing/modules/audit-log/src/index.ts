import { combineQueueProcessors } from '@metorial/queue';
import { auditLogCleanupQueueProcessor, systemActorBackfillQueueProcessors } from './queues';

export * from './queues';
export * from './services';

export let auditLogQueueProcessor = combineQueueProcessors([
  auditLogCleanupQueueProcessor,
  systemActorBackfillQueueProcessors
]);
