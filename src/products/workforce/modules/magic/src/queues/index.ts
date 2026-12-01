import { createBackfillWatchdog } from '@lowerdeck/backfill';
import { getConfig } from '@metorial/config';
import { combineQueueProcessors } from '@metorial/queue';
import {
  magicBackingBackfillQueueProcessor,
  magicMcpEndpointBackingBackfill,
  magicMcpServerBackingBackfill
} from './backingBackfill';
import { magicLifecycleQueueProcessor } from './lifecycle';
import {
  magicMcpEndpointOwnerActorBackfill,
  magicMcpServerOwnerActorBackfill,
  magicOwnerActorQueueProcessor
} from './ownerActor';
import { magicOwnerIdentityQueueProcessor } from './ownerIdentity';
import { magicSearchQueueProcessor } from './search';

export * from './lifecycle';
export * from './search';

let magicBackfillWatchdog = createBackfillWatchdog({
  name: 'magic/backfill/watchdog',
  redisUrl: getConfig().redisUrl,
  backfills: [
    magicMcpServerBackingBackfill,
    magicMcpEndpointBackingBackfill,
    magicMcpServerOwnerActorBackfill,
    magicMcpEndpointOwnerActorBackfill
  ]
});

export let magicQueues = combineQueueProcessors([
  magicLifecycleQueueProcessor,
  magicSearchQueueProcessor,
  magicOwnerActorQueueProcessor,
  magicOwnerIdentityQueueProcessor,
  magicBackingBackfillQueueProcessor,
  magicBackfillWatchdog
]);
