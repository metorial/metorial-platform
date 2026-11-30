import { combineQueueProcessors } from '@lowerdeck/queue';
import { eraseScopeJob } from './eraseScope';
import { eraseUserProcessor } from './eraseUser';

export let erasureQueueProcessor = combineQueueProcessors([
  eraseUserProcessor,
  eraseScopeJob.processor
]);
