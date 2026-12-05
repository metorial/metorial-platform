import { combineQueueProcessors } from '@lowerdeck/queue';
import { cleanupProcessor } from './queues/cleanup';
import { evaluateProcessor } from './queues/evaluate';

import './listeners';

export { evaluateLimitAlerts } from './internal/evaluate';
export { evaluateCron } from './queues/evaluate';
export * from './lib/thresholds';
export * from './services/instanceAlertRecipient';
export * from './services/limitAlert';
export * from './services/limitAlertRecipient';
export * from './services/limitAlertTrigger';

export let alertsQueueProcessor = combineQueueProcessors([
  evaluateProcessor,
  cleanupProcessor
]);
