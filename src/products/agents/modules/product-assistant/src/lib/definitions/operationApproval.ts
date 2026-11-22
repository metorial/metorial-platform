export type AgentOperationEffect = 'read' | 'write' | 'destructive';

export type AgentOperationApprovalMetadata = {
  key: string;
  group: string;
  title: string;
  method: string;
  path: string;
  effect: AgentOperationEffect;
};

export let agentOperationMetadataKey = Symbol.for('metorial.agent.operation');

let effects = new Set<string>(['read', 'write', 'destructive']);

export let getAgentOperationMetadata = (
  toolDefinition: unknown
): AgentOperationApprovalMetadata | undefined => {
  if (!toolDefinition || typeof toolDefinition != 'object') return undefined;

  let metadata = (toolDefinition as Record<symbol, unknown>)[agentOperationMetadataKey];
  if (!metadata || typeof metadata != 'object') return undefined;

  let value = metadata as Record<string, unknown>;
  if (typeof value.key != 'string') return undefined;

  return {
    key: value.key,
    group: typeof value.group == 'string' ? value.group : '',
    title: typeof value.title == 'string' ? value.title : value.key,
    method: typeof value.method == 'string' ? value.method : '',
    path: typeof value.path == 'string' ? value.path : '',
    effect:
      typeof value.effect == 'string' && effects.has(value.effect)
        ? (value.effect as AgentOperationEffect)
        : 'write'
  };
};
