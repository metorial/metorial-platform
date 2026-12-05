import { runQueueProcessors } from '@lowerdeck/queue';
import { cleanupProcessor } from './queues/cleanup';
import { codeBucketQueueProcessor } from './queues/codeBucket';
import { purgeDeletedTenantProcessors } from './queues/purgeDeletedTenant';
import { scmQueueProcessor } from './queues/scm';

await runQueueProcessors([
  cleanupProcessor,
  scmQueueProcessor,
  codeBucketQueueProcessor,
  purgeDeletedTenantProcessors
]);
