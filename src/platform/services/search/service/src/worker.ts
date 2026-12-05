import { runQueueProcessors } from '@lowerdeck/queue';
import { cleanupProcessor } from './queues/cleanup';
import { purgeDeletedTenantProcessor } from './queues/purgeDeletedTenant';
import { deleteRecordQueueProcessor, indexRecordQueueProcessor } from './queues/record';

await runQueueProcessors([
  indexRecordQueueProcessor,
  deleteRecordQueueProcessor,
  cleanupProcessor,
  purgeDeletedTenantProcessor
]);
