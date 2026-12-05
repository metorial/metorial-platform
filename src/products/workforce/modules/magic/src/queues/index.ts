import { createBackfillWatchdog } from '@lowerdeck/backfill';
import { getConfig } from '@metorial/config';
import { combineQueueProcessors } from '@metorial/queue';
import {
  magicBackingBackfillQueueProcessor,
  magicMcpEndpointBackingBackfill,
  magicMcpServerBackingBackfill
} from './backingBackfill';
import {
  magicEndpointMembersQueueProcessor,
  magicMcpEndpointMembersBackfill
} from './endpointMembers';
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
    magicMcpEndpointOwnerActorBackfill,
    magicMcpEndpointMembersBackfill
  ]
});

export let magicQueues = combineQueueProcessors([
  magicLifecycleQueueProcessor,
  magicSearchQueueProcessor,
  magicOwnerActorQueueProcessor,
  magicOwnerIdentityQueueProcessor,
  magicBackingBackfillQueueProcessor,
  magicEndpointMembersQueueProcessor,
  magicBackfillWatchdog
]);
