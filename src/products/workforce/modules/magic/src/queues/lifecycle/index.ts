import { combineQueueProcessors } from '@metorial/queue';
import {
  magicMcpEndpointCreatedQueueProcessor,
  magicMcpEndpointDeletedQueueProcessor,
  magicMcpEndpointUpdatedQueueProcessor
} from './magicMcpEndpoint';
import {
  magicMcpEndpointMemberAccessRevokedManyQueueProcessor,
  magicMcpEndpointMemberAccessRevokedSingleQueueProcessor
} from './magicMcpEndpointMemberAccess';
import {
  legacyMagicMcpEndpointServerAccessRevokedManyQueueProcessor,
  legacyMagicMcpEndpointServerAccessRevokedSingleQueueProcessor
} from './magicMcpEndpointServerAccessLegacy';
import {
  magicMcpEndpointResyncManyQueueProcessor,
  magicMcpEndpointResyncSingleQueueProcessor
} from './magicMcpEndpointResync';
import {
  magicMcpGroupCreatedQueueProcessor,
  magicMcpGroupDeletedQueueProcessor,
  magicMcpGroupUpdatedQueueProcessor
} from './magicMcpGroup';
import {
  magicMcpServerCreatedQueueProcessor,
  magicMcpServerDeletedQueueProcessor,
  magicMcpServerUpdatedQueueProcessor
} from './magicMcpServer';
import { consumerProfileDeletedMagicMcpTokensQueueProcessor } from './magicMcpToken';
import {
  magicMcpBackingCleanupBackingsManyQueueProcessor,
  magicMcpBackingCleanupIntegrationInstancesManyQueueProcessor,
  magicMcpBackingCleanupManyQueueProcessor,
  magicMcpBackingCleanupProviderTemplateQueueProcessor,
  magicMcpBackingCleanupProviderTemplatesManyQueueProcessor,
  magicMcpBackingCleanupServerQueueProcessor
} from './magicMcpBackingCleanup';
import {
  providerTemplateArchivedQueueProcessor,
  providerTemplateCreatedQueueProcessor,
  providerTemplateUpdatedQueueProcessor
} from './providerTemplate';

export * from './magicMcpEndpoint';
export * from './magicMcpEndpointMemberAccess';
export * from './magicMcpEndpointResync';
export * from './magicMcpGroup';
export * from './magicMcpServer';
export * from './magicMcpToken';
export * from './magicMcpBackingCleanup';
export * from './providerTemplate';

export let magicLifecycleQueueProcessor = combineQueueProcessors([
  magicMcpEndpointCreatedQueueProcessor,
  magicMcpEndpointUpdatedQueueProcessor,
  magicMcpEndpointDeletedQueueProcessor,
  magicMcpEndpointMemberAccessRevokedManyQueueProcessor,
  magicMcpEndpointMemberAccessRevokedSingleQueueProcessor,
  legacyMagicMcpEndpointServerAccessRevokedManyQueueProcessor,
  legacyMagicMcpEndpointServerAccessRevokedSingleQueueProcessor,
  magicMcpEndpointResyncManyQueueProcessor,
  magicMcpEndpointResyncSingleQueueProcessor,
  magicMcpGroupCreatedQueueProcessor,
  magicMcpGroupUpdatedQueueProcessor,
  magicMcpGroupDeletedQueueProcessor,
  magicMcpServerCreatedQueueProcessor,
  magicMcpServerUpdatedQueueProcessor,
  magicMcpServerDeletedQueueProcessor,
  consumerProfileDeletedMagicMcpTokensQueueProcessor,
  magicMcpBackingCleanupManyQueueProcessor,
  magicMcpBackingCleanupBackingsManyQueueProcessor,
  magicMcpBackingCleanupIntegrationInstancesManyQueueProcessor,
  magicMcpBackingCleanupServerQueueProcessor,
  magicMcpBackingCleanupProviderTemplatesManyQueueProcessor,
  magicMcpBackingCleanupProviderTemplateQueueProcessor,
  providerTemplateCreatedQueueProcessor,
  providerTemplateUpdatedQueueProcessor,
  providerTemplateArchivedQueueProcessor
]);
