import { eraseScopeJob } from './queues/eraseScope';

export { eraseScopePhases, type ErasureSubject } from './queues/eraseScope';
export * from './services';

export let erasureQueueProcessor = eraseScopeJob.processor;
