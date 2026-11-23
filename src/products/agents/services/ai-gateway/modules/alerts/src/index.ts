import { combineQueueProcessors } from '@lowerdeck/queue';
import { cleanupProcessor } from './queues/cleanup';
import { evaluateProcessor } from './queues/evaluate';

import './listeners';

export { evaluateInstanceAlerts } from './internal/evaluate';
export { defaultAlertThresholds } from './listeners';
export { evaluateCron as spendAlertEvaluateCron } from './queues/evaluate';
export * from './services/spendAlert';

export let alertsQueueProcessor = combineQueueProcessors([
  evaluateProcessor,
  cleanupProcessor
]);
