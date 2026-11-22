import { describe, expect, it } from 'vitest';
import type { StateItem } from '../../types';
import { AgentRunState } from './state';
import { createSubagentRelay } from './subagentRelay';

type SubagentItem = Extract<StateItem, { type: 'subagent' }>;

let startTask = (runState: AgentRunState, toolCallId: string, prompt: string) =>
  runState.pipe({
    type: 'tool.start',
    toolCallId,
    toolName: 'task',
    input: { agent: 'explore', prompt }
  });

let subagents = (runState: AgentRunState) =>
  runState
    .result()
    .state.items.filter((item): item is SubagentItem => item.type == 'subagent');

let explore = (toolCallId: string) => [{ agent: 'explore', toolCallId }];

describe('subagent state', () => {
  it('keeps parallel runs of the same agent in separate items', () => {
    let runState = new AgentRunState();
    startTask(runState, 'call_a', 'Check GitHub');
    startTask(runState, 'call_b', 'Check Slack');

    runState.pipeSubagent(explore('call_a'), {
      type: 'tool.start',
      toolCallId: 'inner_a',
      toolName: 'listToolCalls',
      input: {}
    });
    runState.pipeSubagent(explore('call_b'), { type: 'text.done', text: 'Slack report' });
    runState.pipeSubagent(explore('call_a'), {
      type: 'tool.done',
      toolCallId: 'inner_a',
      toolName: 'listToolCalls',
      output: { count: 3 }
    });

    runState.pipe({
      type: 'tool.done',
      toolCallId: 'call_a',
      toolName: 'task',
      output: '<task_result>\nGitHub regressed\n</task_result>'
    });

    let [a, b] = subagents(runState);
    expect(a?.task).toBe('Check GitHub');
    expect(a?.status).toBe('completed');
    expect(a?.result).toBe('GitHub regressed');
    expect(a?.items.map(item => item.type)).toEqual(['tool']);

    expect(b?.task).toBe('Check Slack');
    expect(b?.status).toBe('running');
    expect(b?.items.map(item => item.type)).toEqual(['message']);
  });

  it('creates a placeholder when child events arrive before the task call', () => {
    let runState = new AgentRunState();
    runState.pipeSubagent(explore('call_a'), { type: 'reasoning.delta', text: 'Looking' });
    startTask(runState, 'call_a', 'Check GitHub');

    let items = subagents(runState);
    expect(items).toHaveLength(1);
    expect(items[0]?.task).toBe('Check GitHub');
    expect(items[0]?.items.map(item => item.type)).toEqual(['reasoning']);
  });

  it('marks a failed subagent', () => {
    let runState = new AgentRunState();
    startTask(runState, 'call_a', 'Check Linear');
    runState.pipe({
      type: 'tool.error',
      toolCallId: 'call_a',
      toolName: 'task',
      error: '429 Too Many Requests'
    });

    let [item] = subagents(runState);
    expect(item?.status).toBe('failed');
    expect(item?.error?.message).toBe('429 Too Many Requests');
  });

  it('cancels running subagents and their running steps', () => {
    let runState = new AgentRunState();
    startTask(runState, 'call_a', 'Check GitHub');
    runState.pipeSubagent(explore('call_a'), {
      type: 'tool.start',
      toolCallId: 'inner_a',
      toolName: 'listToolCalls',
      input: {}
    });

    runState.cancel();
    runState.pipeSubagent(explore('call_a'), { type: 'text.done', text: 'late' });

    let [item] = subagents(runState);
    expect(item?.status).toBe('cancelled');
    let inner = item?.items[0];
    expect(inner?.type == 'tool' && inner.calls[0]?.status).toBe('cancelled');
    expect(item?.items).toHaveLength(1);
  });

  it('adds subagent usage to the run totals', () => {
    let runState = new AgentRunState();
    startTask(runState, 'call_a', 'Check GitHub');
    runState.pipeSubagent(explore('call_a'), {
      type: 'step.done',
      stepNumber: 0,
      finishReason: 'stop',
      usage: { inputTokens: 100, outputTokens: 20, totalTokens: 120 }
    });

    let result = runState.result();
    expect(result.usage.totalTokens).toBe(120);
    expect(result.metadata.usageEvents?.[0]?.eventType).toBe('subagent:step.done');
  });

  it('buffers relay events until a run state attaches', () => {
    let relay = createSubagentRelay();
    relay.emit(explore('call_a'), { type: 'text.done', text: 'Early' });

    let runState = new AgentRunState();
    relay.attach(runState);
    startTask(runState, 'call_a', 'Check GitHub');

    let [item] = subagents(runState);
    expect(item?.items.map(item => item.type)).toEqual(['message']);
  });
});
