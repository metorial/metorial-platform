import { combineQueueProcessors } from '@lowerdeck/queue';
import { adminCleanupCron } from './cron/cleanup';
import { purgeDeletedAppProcessor } from './queues/purgeDeletedApp';

export { ADMIN_APP_SLUG, adminAppClientId, ensureAdminApp } from './lib/adminApp';
export * from './queues/purgeDeletedApp';
export * from './services/admin';

export let adminQueueProcessor = combineQueueProcessors([
  adminCleanupCron,
  purgeDeletedAppProcessor
]);
