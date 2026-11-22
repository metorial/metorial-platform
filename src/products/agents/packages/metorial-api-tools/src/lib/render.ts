import type { AgentApiCatalog } from './types';

export let renderAgentApiGroupCatalog = (catalog: AgentApiCatalog) =>
  catalog.groups
    .map(
      g =>
        `- \`${g.group}\` (${g.operationCount} ${g.operationCount == 1 ? 'operation' : 'operations'}): ${g.description}`
    )
    .join('\n');
