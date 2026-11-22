import type { LanguageModelV3StreamPart } from '@ai-sdk/provider';
import { convertArrayToReadableStream, MockLanguageModelV3 } from 'ai/test';
import { describe, expect, it, vi } from 'vitest';
import type { AgentEvent, SubagentPathEntry } from './agent';

let connected = vi.hoisted(() => [] as unknown[]);

vi.mock('./lib/mcp', async importOriginal => ({
  ...(await importOriginal<typeof import('./lib/mcp')>()),
  connectMCPServers: async (configs: unknown) => {
    connected.push(configs);
    return { clients: [], tools: {} };
  },
  closeMCPClients: async () => {}
}));

let { Agent } = await import('./agent');

let usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 5, text: 5, reasoning: 0 }
};

let stream = (parts: LanguageModelV3StreamPart[]) => ({
  stream: convertArrayToReadableStream<LanguageModelV3StreamPart>([
    { type: 'stream-start', warnings: [] },
    ...parts
  ])
});

let textReply = (text: string) =>
  stream([
    { type: 'text-start', id: 't1' },
    { type: 'text-delta', id: 't1', delta: text },
    { type: 'text-end', id: 't1' },
    { type: 'finish', finishReason: { unified: 'stop', raw: undefined }, usage }
  ]);

let taskCall = (toolCallId: string, prompt: string): LanguageModelV3StreamPart => ({
  type: 'tool-call',
  toolCallId,
  toolName: 'task',
  input: JSON.stringify({ agent: 'explore', prompt })
});

describe('subagent events', () => {
  it('tags parallel runs of the same agent with their task call id', async () => {
    let parentCalls = 0;
    let parentModel = new MockLanguageModelV3({
      doStream: async () => {
        parentCalls++;
        if (parentCalls == 1) {
          return stream([
            taskCall('call_a', 'Check GitHub'),
            taskCall('call_b', 'Check Slack'),
            { type: 'finish', finishReason: { unified: 'tool-calls', raw: undefined }, usage }
          ]);
        }
        return textReply('All done');
      }
    });

    let childModel = new MockLanguageModelV3({
      doStream: async options => {
        let prompt = JSON.stringify(options.prompt);
        return textReply(prompt.includes('GitHub') ? 'GitHub report' : 'Slack report');
      }
    });

    let mcpServers = { metorial: { type: 'http' as const, url: 'http://mcp.test' } };
    let explore = new Agent({
      name: 'explore',
      description: 'Explores',
      model: childModel,
      instructions: false,
      mcpServers
    });

    let seen: Array<{ path: SubagentPathEntry[]; event: AgentEvent }> = [];
    let parent = new Agent({
      name: 'main',
      model: parentModel,
      instructions: false,
      subagents: [explore],
      onSubagentEvent: (path, event) => seen.push({ path, event })
    });

    let parentEvents: AgentEvent[] = [];
    for await (let event of parent.run([], 'Compare providers')) parentEvents.push(event);

    let textByCall = new Map<string, string>();
    for (let { path, event } of seen) {
      expect(path).toHaveLength(1);
      expect(path[0]?.agent).toBe('explore');
      if (event.type == 'text.done') textByCall.set(path[0]!.toolCallId, event.text);
    }

    expect(textByCall.get('call_a')).toBe('GitHub report');
    expect(textByCall.get('call_b')).toBe('Slack report');
    expect(connected.filter(config => config == mcpServers)).toHaveLength(2);

    let done = parentEvents.filter(event => event.type == 'tool.done');
    expect(done.map(event => event.type == 'tool.done' && event.toolCallId).sort()).toEqual([
      'call_a',
      'call_b'
    ]);
  });
});
