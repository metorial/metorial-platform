import { combineQueueProcessors } from '@lowerdeck/queue';
import { deliverQueueProcessor } from './deliver';
import { retentionQueueProcessor } from './retention';

export * from './deliver';
export * from './retention';

export let pipelineQueueProcessor = combineQueueProcessors([
  deliverQueueProcessor,
  retentionQueueProcessor
]);
