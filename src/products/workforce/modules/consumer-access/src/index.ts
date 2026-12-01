import { createBackfillWatchdog } from '@lowerdeck/backfill';
import { getConfig } from '@metorial/config';
import { combineQueueProcessors } from '@metorial/queue';
import { consumerAccessLevelBackfill } from './cron/backfillAccessLevel';
import { cleanupOrphanedSkillPluginAccessCron } from './cron/cleanupOrphanedSkillPluginAccess';
import { sendApprovedConsumerAccessRequestEmailQueueProcessor } from './queues/accessRequest/sendApprovedConsumerAccessRequestEmail';
import { sendRejectedConsumerAccessRequestEmailQueueProcessor } from './queues/accessRequest/sendRejectedConsumerAccessRequestEmail';
import {
  consumerAccessDeleteQueueProcessor,
  consumerAccessListingDeleteQueueProcessor,
  consumerTargetAccessCleanupManyQueueProcessor
} from './queues/lifecycle/consumerAccessCleanup';
import {
  consumerAccessRequestCreatedQueueProcessor,
  consumerAccessRequestUpdatedQueueProcessor
} from './queues/lifecycle/consumerAccessRequest';
import { indexConsumerAccessRequestSearchQueueProcessor } from './queues/search/consumerAccessRequest';

export * from './services';
export { enqueueConsumerTargetAccessCleanup } from './queues/lifecycle/consumerAccessCleanup';

let consumerAccessBackfillWatchdog = createBackfillWatchdog({
  name: 'cons/access/backfill/watchdog',
  redisUrl: getConfig().redisUrl,
  backfills: [consumerAccessLevelBackfill]
});

export let consumerAccessQueueProcessor = combineQueueProcessors([
  indexConsumerAccessRequestSearchQueueProcessor,
  sendApprovedConsumerAccessRequestEmailQueueProcessor,
  sendRejectedConsumerAccessRequestEmailQueueProcessor,
  consumerTargetAccessCleanupManyQueueProcessor,
  consumerAccessListingDeleteQueueProcessor,
  consumerAccessDeleteQueueProcessor,
  consumerAccessRequestCreatedQueueProcessor,
  consumerAccessRequestUpdatedQueueProcessor,
  consumerAccessLevelBackfill.processor,
  consumerAccessBackfillWatchdog,
  cleanupOrphanedSkillPluginAccessCron
]);
