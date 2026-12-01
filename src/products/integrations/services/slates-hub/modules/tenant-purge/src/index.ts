import { combineQueueProcessors } from '@lowerdeck/queue';
import { tenantPurgeProcessors } from './queues/purge';

export let tenantPurgeQueueProcessor = combineQueueProcessors([tenantPurgeProcessors]);
