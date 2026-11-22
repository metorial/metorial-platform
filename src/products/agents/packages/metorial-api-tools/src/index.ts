export type {
  AgentApiCallResult,
  AgentApiCatalog,
  AgentApiClient,
  AgentApiEffect,
  AgentApiGroup,
  AgentApiMethod,
  AgentApiOperation,
  AgentApiSurface
} from './lib/types';
export {
  agentApiVersionBySurface,
  buildAgentApiCatalog,
  getAgentApiCatalog,
  registerAgentApiVersions
} from './lib/catalog';
export { createAgentApiClient } from './lib/client';
export { classifyEffect } from './lib/effects';
export { deriveAgentApiGroup, deriveAgentApiKey, isValidAgentApiKey } from './lib/keys';
export {
  agentOperationMetadataKey,
  createAgentApiTools,
  getAgentOperationMetadata,
  type AgentOperationMetadata
} from './lib/tools';
export type { AgentApiSpillOptions, AgentApiToolOutput } from './lib/spill';
export { createMetorialBashCommand } from './lib/bash';
export { renderAgentApiGroupCatalog } from './lib/render';
export { introspectedTypeToJsonSchema } from './lib/schema';
