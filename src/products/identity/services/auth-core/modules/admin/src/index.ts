import { combineQueueProcessors } from '@lowerdeck/queue';
import { adminCleanupCron } from './cron/cleanup';
import { purgeDeletedAppProcessor } from './queues/purgeDeletedApp';

export * from './queues/purgeDeletedApp';
export * from './services/admin';

export let adminQueueProcessor = combineQueueProcessors([
  adminCleanupCron,
  purgeDeletedAppProcessor
]);
