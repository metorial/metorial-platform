import { jsonSchema, tool, type Tool } from 'ai';
import { spillLargeResult, type AgentApiSpillOptions } from './spill';
import type {
  AgentApiCatalog,
  AgentApiClient,
  AgentApiEffect,
  AgentApiOperation
} from './types';

export let agentOperationMetadataKey: symbol = Symbol.for('metorial.agent.operation');

export interface AgentOperationMetadata {
  key: string;
  group: string;
  title: string;
  method: string;
  path: string;
  effect: AgentApiEffect;
}

export let getAgentOperationMetadata = (t: unknown): AgentOperationMetadata | undefined =>
  t && typeof t == 'object' ? (t as any)[agentOperationMetadataKey] : undefined;

export let createAgentApiTools = (d: {
  catalog: AgentApiCatalog;
  client: AgentApiClient;
  needsApproval: (
    op: AgentApiOperation,
    input: Record<string, unknown>
  ) => boolean | Promise<boolean>;
  spill: AgentApiSpillOptions;
  coreToolKeys: string[];
}): Record<string, Tool> => {
  let core = new Set(d.coreToolKeys);
  let tools: Record<string, Tool> = {};

  for (let op of d.catalog.operations) {
    let metadata: AgentOperationMetadata = {
      key: op.key,
      group: op.group,
      title: op.title,
      method: op.method,
      path: op.path,
      effect: op.effect
    };

    let apiTool = tool({
      description: op.description,
      title: op.title,
      inputSchema: jsonSchema<Record<string, unknown>>(op.inputSchema),
      needsApproval: async input =>
        d.needsApproval(op, (input ?? {}) as Record<string, unknown>),
      ...(core.has(op.key) ? {} : { providerOptions: { anthropic: { deferLoading: true } } }),
      execute: async (input, options) => {
        let result = await d.client.call(op, (input ?? {}) as Record<string, unknown>);
        return spillLargeResult({ result, toolCallId: options.toolCallId, spill: d.spill });
      }
    });

    tools[op.key] = Object.assign(apiTool, { [agentOperationMetadataKey]: metadata }) as Tool;
  }

  return tools;
};
