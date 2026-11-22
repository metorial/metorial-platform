import { describe, expect, it } from 'vitest';
import {
  AgentRunState,
  applyClientToolResponses,
  dismissWaitingClientToolCalls,
  getWaitingClientToolCalls
} from './state';

let createWaitingState = () => {
  let runState = new AgentRunState();
  runState.pipe({
    type: 'tool.start',
    toolCallId: 'call_1',
    toolName: 'question',
    input: {
      question: 'What should we do?'
    },
    handoff: {
      title: 'Question',
      description: 'Ask the client a question'
    }
  });

  return runState.result().state;
};

let createQuestionState = () => {
  let runState = new AgentRunState();
  runState.pipe({
    type: 'tool.start',
    toolCallId: 'ask_1',
    toolName: 'askUser',
    input: {
      questions: [
        {
          title: 'Which environment?',
          options: [{ label: 'Staging' }, { label: 'Production' }]
        },
        {
          title: 'Anything else?'
        }
      ]
    },
    handoff: { title: 'Ask user' }
  });

  return runState;
};

describe('client tool state', () => {
  it('marks client tool calls as waiting for the client', () => {
    let state = createWaitingState();
    let waiting = getWaitingClientToolCalls(state);

    expect(waiting).toHaveLength(1);
    expect(waiting[0]?.toolName).toBe('question');
    expect(waiting[0]).toMatchObject({
      kind: 'tool',
      call: {
        id: 'call_1',
        status: 'waiting_for_user',
        handoff: {
          title: 'Question',
          description: 'Ask the client a question'
        }
      }
    });
  });

  it('stores client tool responses and marks calls completed', () => {
    let result = applyClientToolResponses(createWaitingState(), [
      {
        toolCallId: 'call_1',
        output: {
          answer: 'Ship it'
        }
      }
    ]);

    expect(result.remaining).toHaveLength(0);
    expect(result.completed).toEqual([
      {
        toolCallId: 'call_1',
        toolName: 'question',
        output: {
          answer: 'Ship it'
        }
      }
    ]);
    expect(result.state.items[0]).toMatchObject({
      type: 'tool',
      calls: [
        {
          id: 'call_1',
          status: 'completed',
          output: {
            answer: 'Ship it'
          }
        }
      ]
    });
  });

  it('rejects unknown and duplicate client tool responses', () => {
    expect(() =>
      applyClientToolResponses(createWaitingState(), [
        {
          toolCallId: 'missing',
          output: {}
        }
      ])
    ).toThrow('No waiting client tool call found for missing');

    expect(() =>
      applyClientToolResponses(createWaitingState(), [
        {
          toolCallId: 'call_1',
          output: {}
        },
        {
          toolCallId: 'call_1',
          output: {}
        }
      ])
    ).toThrow('Duplicate response for tool call call_1');
  });
});

describe('question items', () => {
  it('creates a waiting question item with normalized ids', () => {
    let result = createQuestionState().result();

    expect(result.status).toBe('waiting_for_user');
    expect(result.state.items[0]).toMatchObject({
      type: 'question',
      status: 'waiting_for_user',
      questions: [
        {
          id: 'q1',
          title: 'Which environment?',
          multiSelect: false,
          allowOther: false,
          options: [
            { id: 'q1_o1', label: 'Staging' },
            { id: 'q1_o2', label: 'Production' }
          ]
        },
        { id: 'q2', title: 'Anything else?', allowOther: true }
      ]
    });
  });

  it('applies validated answers and builds a model-facing output', () => {
    let state = createQuestionState().result().state;
    let result = applyClientToolResponses(state, [
      {
        toolCallId: 'ask_1',
        output: {
          answers: {
            q1: { optionIds: ['q1_o2'] },
            q2: { skipped: true }
          }
        }
      }
    ]);

    expect(result.remaining).toHaveLength(0);
    expect(result.completed[0]?.output).toEqual({
      answers: [
        { question: 'Which environment?', selected: ['Production'], other: undefined },
        { question: 'Anything else?', skipped: true }
      ]
    });
    expect(result.state.items[0]).toMatchObject({ type: 'question', status: 'completed' });
  });

  it('rejects invalid answers', () => {
    let state = createQuestionState().result().state;

    expect(() =>
      applyClientToolResponses(state, [
        {
          toolCallId: 'ask_1',
          output: { answers: { q1: { optionIds: ['q1_o1', 'q1_o2'] } } }
        }
      ])
    ).toThrow(/single option/);
  });

  it('dismisses waiting questions', () => {
    let state = createQuestionState().result().state;
    let result = dismissWaitingClientToolCalls(state);

    expect(result.state.items[0]).toMatchObject({
      type: 'question',
      status: 'cancelled',
      dismissed: true
    });
    expect(result.completed[0]?.output).toMatchObject({ dismissed: true });
  });
});

describe('chronological items', () => {
  it('only merges tool calls into the trailing item', () => {
    let runState = new AgentRunState();

    runState.pipe({
      type: 'tool.start',
      toolCallId: 'r1',
      toolName: 'readFile',
      input: { filePath: 'a.ts' }
    });
    runState.pipe({
      type: 'tool.start',
      toolCallId: 'r2',
      toolName: 'grep',
      input: { pattern: 'x' }
    });
    runState.pipe({ type: 'tool.done', toolCallId: 'r1', toolName: 'readFile', output: 'a' });
    runState.pipe({ type: 'tool.done', toolCallId: 'r2', toolName: 'grep', output: 'b' });
    runState.pipe({ type: 'text.delta', text: 'Looking further' });
    runState.pipe({ type: 'text.done', text: 'Looking further' });
    runState.pipe({
      type: 'tool.start',
      toolCallId: 'r3',
      toolName: 'readFile',
      input: { filePath: 'b.ts' }
    });
    runState.pipe({ type: 'tool.start', toolCallId: 'm1', toolName: 'lookup', input: {} });
    runState.pipe({ type: 'tool.start', toolCallId: 'm2', toolName: 'lookup', input: {} });
    runState.pipe({
      type: 'tool.start',
      toolCallId: 'b1',
      toolName: 'bash',
      input: { command: 'ls' }
    });
    runState.pipe({ type: 'tool.start', toolCallId: 'm3', toolName: 'lookup', input: {} });
    runState.pipe({ type: 'tool.done', toolCallId: 'm1', toolName: 'lookup', output: 1 });

    let items = runState.result().state.items;

    expect(items.map(item => item.type)).toEqual([
      'files/explore',
      'message',
      'files/explore',
      'tool',
      'shell',
      'tool'
    ]);
    expect(items[0]).toMatchObject({ operations: [{ id: 'r1' }, { id: 'r2' }] });
    expect(items[2]).toMatchObject({ operations: [{ id: 'r3' }] });
    expect(items[3]).toMatchObject({
      calls: [
        { id: 'm1', status: 'completed' },
        { id: 'm2', status: 'running' }
      ]
    });
    expect(items[5]).toMatchObject({ calls: [{ id: 'm3' }] });
  });

  it('records item timing', () => {
    let runState = new AgentRunState();

    runState.pipe({ type: 'tool.start', toolCallId: 'r1', toolName: 'readFile', input: {} });
    let running = runState.result().state.items[0];
    expect(running?.startedAt).toBeTypeOf('string');
    expect(running?.completedAt).toBeUndefined();

    runState.pipe({ type: 'tool.done', toolCallId: 'r1', toolName: 'readFile', output: '' });
    expect(runState.result().state.items[0]?.completedAt).toBeTypeOf('string');
  });

  it('maps web tools to web items', () => {
    let runState = new AgentRunState();

    runState.pipe({
      type: 'tool.start',
      toolCallId: 'w1',
      toolName: 'webSearch',
      input: { query: 'metorial' }
    });
    runState.pipe({
      type: 'tool.start',
      toolCallId: 'w2',
      toolName: 'getWebContent',
      input: { url: 'https://metorial.com' }
    });
    runState.pipe({
      type: 'tool.done',
      toolCallId: 'w1',
      toolName: 'webSearch',
      output: {
        results: [{ title: 'Metorial', url: 'https://metorial.com', description: 'MCP' }]
      }
    });

    let items = runState.result().state.items;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      type: 'web',
      operations: [
        {
          type: 'search',
          query: 'metorial',
          status: 'completed',
          results: [{ title: 'Metorial', url: 'https://metorial.com', description: 'MCP' }]
        },
        { type: 'fetch', url: 'https://metorial.com', status: 'running' }
      ]
    });
  });

  it('creates todos items from validated tool output', () => {
    let runState = new AgentRunState();
    let todos = [{ id: 't1', content: 'Plan', status: 'in_progress' }];

    runState.pipe({
      type: 'tool.start',
      toolCallId: 't',
      toolName: 'updateTodos',
      input: { todos }
    });
    expect(runState.result().state.items).toHaveLength(0);

    runState.pipe({
      type: 'tool.done',
      toolCallId: 't',
      toolName: 'updateTodos',
      output: { todos }
    });
    expect(runState.result().state.items[0]).toMatchObject({ type: 'todos', todos });
  });

  it('maps handoffs to agent_handoff items with the new conversation', () => {
    let runState = new AgentRunState();

    runState.pipe({
      type: 'tool.start',
      toolCallId: 'h1',
      toolName: 'handoffToAssistant',
      input: { assistant: 'builder', title: 'Build the report', task: 'Summarize usage' }
    });
    expect(runState.result().state.items).toMatchObject([
      {
        type: 'agent_handoff',
        status: 'running',
        assistant: { slug: 'builder', name: 'builder' },
        title: 'Build the report',
        description: 'Summarize usage'
      }
    ]);

    runState.pipe({
      type: 'tool.done',
      toolCallId: 'h1',
      toolName: 'handoffToAssistant',
      output: {
        conversationId: 'conv_123',
        assistant: { slug: 'builder', name: 'Builder' }
      }
    });

    let [item] = runState.result().state.items;
    expect(item).toMatchObject({
      type: 'agent_handoff',
      status: 'completed',
      conversationId: 'conv_123',
      assistant: { slug: 'builder', name: 'Builder' }
    });
    expect(item?.completedAt).toBeTruthy();
  });

  it('marks failed handoffs with the error', () => {
    let runState = new AgentRunState();

    runState.pipe({
      type: 'tool.start',
      toolCallId: 'h2',
      toolName: 'handoffToAssistant',
      input: { assistant: 'missing', title: 'Nope' }
    });
    runState.pipe({
      type: 'tool.error',
      toolCallId: 'h2',
      toolName: 'handoffToAssistant',
      error: 'Unknown agent'
    });

    expect(runState.result().state.items[0]).toMatchObject({
      type: 'agent_handoff',
      status: 'failed',
      error: { message: 'Unknown agent' }
    });
  });

  it('cancels unfinished items when the run is stopped', () => {
    let runState = new AgentRunState();

    runState.pipe({
      type: 'tool.start',
      toolCallId: 'b1',
      toolName: 'bash',
      input: { command: 'sleep 10' }
    });
    runState.pipe({ type: 'text.delta', text: 'Partial' });
    runState.cancel();

    let result = runState.result();
    expect(result.status).toBe('cancelled');
    expect(result.state.items).toMatchObject([
      { type: 'shell', status: 'cancelled' },
      { type: 'message', status: 'cancelled' }
    ]);
  });
});
