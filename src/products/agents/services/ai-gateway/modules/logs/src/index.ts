import { combineQueueProcessors } from '@lowerdeck/queue';
import { contentExpiryQueueProcessor } from './queues/contentExpiry';
import { modelUsageQueueProcessor } from './queues/modelUsage';

export { splitLogCost } from './lib/cost';
export {
  decodeLogCursor,
  encodeLogCursor,
  newerThanCursor,
  olderThanCursor,
  type LogCursor
} from './lib/cursor';
export { usageFilterMatch } from './lib/filter';
export { toPublicInferenceLog, type PublicInferenceLog } from './lib/publicShape';
export {
  usageIntervalSlugs,
  type UsageInterval,
  type UsageRow,
  type UsageRowLite
} from './lib/usage';
export * from './services/inferenceLog';
export * from './services/inferenceLogExport';
export { contentExpiryCron } from './queues/contentExpiry';

export let logsQueueProcessor = combineQueueProcessors([
  modelUsageQueueProcessor,
  contentExpiryQueueProcessor
]);
