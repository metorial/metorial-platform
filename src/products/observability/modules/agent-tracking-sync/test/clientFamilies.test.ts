import { findDetectionTool } from '@metorial/model-catalog/detection';
import { agentSeeds } from '@metorial/model-catalog/src/registry/agents';
import { describe, expect, it } from 'vitest';
import {
  agentIdOfClientFamily,
  agentName,
  clientFamilies,
  clientFamilyKeys,
  clientFamilyName,
  clientFamilyOfAgent,
  fromServiceFamily,
  toServiceFamily
} from '../src/definitions/clientFamilies';

// A hand copy of the families the agent-tracking service records usage under (its dialect
// manifests and the GenAI families in genai.ts): the service packages are not dependencies here.
let reportedServiceFamilies = [
  'claude-code',
  'codex',
  'cursor',
  'antigravity',
  'opencode',
  'copilot'
];

let normalized = (key: string) => key.toLowerCase().replace(/[-_.]/g, '');

let registryAgentOf = (family: string) =>
  agentSeeds.find(agent =>
    [agent.id, ...(agent.aliases ?? [])].some(key => normalized(key) == normalized(family))
  );

describe('client families', () => {
  it('names the families Agent Usage shows by their product names', () => {
    expect(clientFamilyName('claude_code')).toBe('Claude Code');
    expect(clientFamilyName('codex')).toBe('Codex');
    expect(clientFamilyName('cursor')).toBe('Cursor');
    expect(clientFamilyName('antigravity')).toBe('Antigravity');
    expect(clientFamilyName('copilot')).toBe('GitHub Copilot');
    expect(clientFamilyName('opencode')).toBe('OpenCode');
  });

  it('names other families by their agent id in the registry, never by an alias', () => {
    expect(clientFamilyName('kiro')).toBe('Kiro');
    expect(clientFamilyName('cursor-agent')).toBeNull();
    expect(clientFamilyName('not-a-client')).toBeNull();
    expect(clientFamilyName('constructor')).toBeNull();
  });

  it('maps Claude Code between the dashboard and service names', () => {
    expect(toServiceFamily('claude_code')).toBe('claude-code');
    expect(fromServiceFamily('claude-code')).toBe('claude_code');
    expect(toServiceFamily('codex')).toBe('codex');
  });

  it('pins every family to its service spelling and registry agent', () => {
    expect(
      clientFamilyKeys.map(family => [
        family,
        toServiceFamily(family),
        agentIdOfClientFamily(family)
      ])
    ).toEqual([
      ['claude_code', 'claude-code', 'claude-code'],
      ['codex', 'codex', 'codex'],
      ['cursor', 'cursor', 'cursor'],
      ['opencode', 'opencode', 'opencode'],
      ['antigravity', 'antigravity', 'antigravity'],
      ['copilot', 'copilot', 'github-copilot']
    ]);
  });

  it('maps both ways, from either family spelling', () => {
    for (let family of clientFamilyKeys) {
      let agentId = agentIdOfClientFamily(family)!;

      expect(clientFamilyOfAgent(agentId)).toBe(family);
      expect(agentIdOfClientFamily(toServiceFamily(family))).toBe(agentId);
    }

    expect(agentIdOfClientFamily('kiro')).toBeNull();
    expect(agentIdOfClientFamily('constructor')).toBeNull();
    expect(clientFamilyOfAgent('chatgpt')).toBeNull();
  });

  it('names registry agents like their family, else by the registry', () => {
    expect(agentName('opencode')).toBe('OpenCode');
    expect(agentName('github-copilot')).toBe('GitHub Copilot');
    expect(agentName('chatgpt')).toBe('ChatGPT');
    expect(agentName('not-an-agent')).toBe('not-an-agent');
  });

  it('points every family at a registry agent that devices can detect', () => {
    for (let family of clientFamilyKeys) {
      let agentId = clientFamilies[family].agentId;

      expect(agentSeeds.some(agent => agent.id == agentId)).toBe(true);
      expect(findDetectionTool(agentId)?.key).toBe(agentId);
    }
  });

  it('gives a family to every registry agent of the hand-copied service families', () => {
    for (let serviceFamily of reportedServiceFamilies) {
      let agent = registryAgentOf(serviceFamily);

      expect(agent, serviceFamily).toBeDefined();
      expect(clientFamilyOfAgent(agent!.id), agent!.id).toBe(fromServiceFamily(serviceFamily));
    }
  });

  it('agrees with the registry aliases on which agent a family is', () => {
    for (let family of clientFamilyKeys) {
      expect(registryAgentOf(family)?.id).toBe(clientFamilies[family].agentId);
      expect(registryAgentOf(toServiceFamily(family))?.id).toBe(
        clientFamilies[family].agentId
      );
    }
  });
});
