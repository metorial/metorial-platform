import { agentSeeds } from '@metorial/model-catalog/src/registry/agents';

// One row per client family agent tracking reports: the id Metorial stores and shows, the
// spelling the agent-tracking service records, and the agent registry id device detection uses.
export let clientFamilies = {
  claude_code: { name: 'Claude Code', serviceFamily: 'claude-code', agentId: 'claude-code' },
  codex: { name: 'Codex', serviceFamily: 'codex', agentId: 'codex' },
  cursor: { name: 'Cursor', serviceFamily: 'cursor', agentId: 'cursor' },
  opencode: { name: 'OpenCode', serviceFamily: 'opencode', agentId: 'opencode' },
  antigravity: { name: 'Antigravity', serviceFamily: 'antigravity', agentId: 'antigravity' },
  copilot: { name: 'GitHub Copilot', serviceFamily: 'copilot', agentId: 'github-copilot' }
} as const;

export let agentTrackingClientFamilies = {
  claude_code: clientFamilies.claude_code
} as const;

let registryNames = new Map(agentSeeds.map(agent => [agent.id, agent.name]));

type ClientFamily = keyof typeof clientFamilies;

export type AgentTrackingClientFamily = keyof typeof agentTrackingClientFamilies;

export let clientFamilyKeys = Object.keys(clientFamilies) as ClientFamily[];

export let agentTrackingClientFamilyKeys = Object.keys(
  agentTrackingClientFamilies
) as AgentTrackingClientFamily[];

let isClientFamily = (family: string): family is ClientFamily =>
  Object.prototype.hasOwnProperty.call(clientFamilies, family);

export let toServiceFamily = (family: string) =>
  isClientFamily(family) ? clientFamilies[family].serviceFamily : family;

export let fromServiceFamily = (family: string) =>
  isClientFamily(family)
    ? family
    : (clientFamilyKeys.find(key => clientFamilies[key].serviceFamily == family) ?? family);

export let clientFamilyName = (family: string): string | null =>
  isClientFamily(family) ? clientFamilies[family].name : (registryNames.get(family) ?? null);

export let agentIdOfClientFamily = (family: string): string | null => {
  let key = fromServiceFamily(family);

  return isClientFamily(key) ? clientFamilies[key].agentId : null;
};

export let clientFamilyOfAgent = (agentId: string): ClientFamily | null =>
  clientFamilyKeys.find(key => clientFamilies[key].agentId == agentId) ?? null;

export let agentName = (agentId: string) => {
  let family = clientFamilyOfAgent(agentId);

  return family ? clientFamilies[family].name : (registryNames.get(agentId) ?? agentId);
};
