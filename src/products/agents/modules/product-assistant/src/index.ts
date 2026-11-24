import { combineQueueProcessors } from '@metorial/queue';
import './listeners/actorRetention';
import { deleteProjectQueueProcessor } from './queues/deleteProject';
import { generateAssistantConversationTitleQueueProcessor } from './queues/generateConversationTitle';
import { processAssistantRequestQueueProcessor } from './queues/processRequest';
import { subspaceIntegrationCleanupProcessor } from './queues/subspaceIntegrationCleanup';

export * from './services';
export * from './types';
export { assistants } from './definitions/assistants';
export { claudeHaiku55 } from './definitions/models/anthropic';
export { getAssistantDefinition } from './lib/definitions/assistantDefinition';
export { createClientReplica } from './lib/delta/client';
export type { DashboardSlackContext } from './definitions/assistants/dashboard/context';
export type { AssistantAccess } from './lib/definitions/implementation';
export { listenToConversationQueue } from './lib/run/queueEvents';
export { listenToAssistantRunDeltas } from './lib/run/redisDeltas';
export * from './lib/attachments';
export * from './lib/userSkills';
export type { AgentRunWireMessage } from './lib/run/state';
export { generateAssistantConversationTitleQueue } from './queues/generateConversationTitle';
export { processAssistantRequestQueue } from './queues/processRequest';

export let productAssistantQueueProcessor = combineQueueProcessors([
  deleteProjectQueueProcessor,
  generateAssistantConversationTitleQueueProcessor,
  processAssistantRequestQueueProcessor,
  subspaceIntegrationCleanupProcessor
]);
