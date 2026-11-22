import { describe, expect, it } from 'vitest';
import type { State } from '../../types';
import {
  AgentRunState,
  applyApprovalToolResponses,
  denyOpenApprovals,
  getOpenApprovalToolCalls,
  REFUSAL_MESSAGE
} from './state';

let operation = {
  key: 'things.delete',
  group: 'things',
  title: 'Delete thing',
  method: 'DELETE',
  path: '/things/:id',
  effect: 'destructive' as const
};

let startApproval = (
  runState: AgentRunState,
  toolCallId: string,
  toolName = 'deleteThing'
) => {
  runState.pipe({
    type: 'tool.start',
    toolCallId,
    toolName,
    input: { id: toolCallId }
  });
  runState.pipe({
    type: 'tool.approval_request',
    toolCallId,
    toolName,
    approvalId: `approval_${toolCallId}`,
    input: { id: toolCallId },
    operation
  });
};

let createApprovalState = (calls = ['call_1']) => {
  let runState = new AgentRunState();
  for (let call of calls) startApproval(runState, call);
  return runState;
};

let usage = { inputTokens: 1, outputTokens: 1, totalTokens: 2 };

describe('approval items', () => {
  it('marks the call waiting with the approval payload and ends the request waiting', () => {
    let runState = createApprovalState();
    runState.pipe({
      type: 'done',
      result: 'waiting_for_approval',
      messages: [],
      totalUsage: usage
    });
    let result = runState.result();

    expect(result.status).toBe('waiting_for_user');
    expect(getOpenApprovalToolCalls(result.state)).toHaveLength(1);
    expect(result.state.items[0]).toMatchObject({
      type: 'tool',
      tool: { key: 'deleteThing' },
      calls: [
        {
          id: 'call_1',
          status: 'waiting_for_user',
          approval: {
            approvalId: 'approval_call_1',
            operationKey: 'things.delete',
            group: 'things',
            title: 'Delete thing',
            method: 'DELETE',
            path: '/things/:id',
            effect: 'destructive',
            input: { id: 'call_1' }
          }
        }
      ]
    });
  });

  it('records approvals and denials and only completes once none are open', () => {
    let state = createApprovalState(['call_1', 'call_2']).result().state;

    let first = applyApprovalToolResponses(state, [
      { toolCallId: 'call_1', decision: 'approve' }
    ]);
    expect(first.remaining.map(({ call }) => call.id)).toEqual(['call_2']);
    expect(first.decided[0]).toMatchObject({
      toolCallId: 'call_1',
      approvalId: 'approval_call_1',
      decision: 'approve'
    });

    let second = applyApprovalToolResponses(first.state, [
      { toolCallId: 'call_2', decision: 'deny', reason: 'Wrong one' }
    ]);
    expect(second.remaining).toHaveLength(0);

    let calls = second.state.items.flatMap(item => (item.type == 'tool' ? item.calls : []));
    expect(calls[0]).toMatchObject({ status: 'running', approval: { decision: 'approve' } });
    expect(calls[1]).toMatchObject({
      status: 'failed',
      error: { message: 'Wrong one' },
      approval: { decision: 'deny', reason: 'Wrong one' }
    });
  });

  it('rejects unknown, repeated and already answered approvals', () => {
    let state = createApprovalState().result().state;

    expect(() =>
      applyApprovalToolResponses(state, [{ toolCallId: 'nope', decision: 'approve' }])
    ).toThrow(/No open approval/);
    expect(() =>
      applyApprovalToolResponses(state, [
        { toolCallId: 'call_1', decision: 'approve' },
        { toolCallId: 'call_1', decision: 'deny' }
      ])
    ).toThrow(/Duplicate/);

    let answered = applyApprovalToolResponses(state, [
      { toolCallId: 'call_1', decision: 'approve' }
    ]).state;
    expect(() =>
      applyApprovalToolResponses(answered, [{ toolCallId: 'call_1', decision: 'approve' }])
    ).toThrow(/No open approval/);
  });

  it('does not mutate the input state', () => {
    let state = createApprovalState().result().state;
    let before = structuredClone(state);

    applyApprovalToolResponses(state, [{ toolCallId: 'call_1', decision: 'approve' }]);

    expect(state).toEqual(before);
  });

  it('denies every open approval with a reason', () => {
    let state = createApprovalState(['call_1', 'call_2']).result().state;
    let denied = denyOpenApprovals(state, 'User sent a new message instead');

    expect(denied.denied).toBe(2);
    expect(getOpenApprovalToolCalls(denied.state)).toHaveLength(0);
    expect(
      denied.state.items.flatMap(item => (item.type == 'tool' ? item.calls : []))
    ).toEqual([
      expect.objectContaining({
        status: 'failed',
        approval: expect.objectContaining({
          decision: 'deny',
          reason: 'User sent a new message instead'
        })
      }),
      expect.objectContaining({ status: 'failed' })
    ]);
  });

  it('completes an approved call when the resumed run reports its result', () => {
    let state = createApprovalState().result().state;
    let approved = applyApprovalToolResponses(state, [
      { toolCallId: 'call_1', decision: 'approve' }
    ]).state;

    let resumed = new AgentRunState([], {}, approved);
    resumed.pipe({
      type: 'tool.done',
      toolCallId: 'call_1',
      toolName: 'deleteThing',
      output: { ok: 1 }
    });
    resumed.pipe({ type: 'done', result: 'complete', messages: [], totalUsage: usage });
    let result = resumed.result();

    expect(result.status).toBe('completed');
    expect(result.state.items[0]).toMatchObject({
      calls: [{ status: 'completed', output: { ok: 1 }, approval: { decision: 'approve' } }]
    });
  });

  it('marks a denied call failed when the SDK reports the denial', () => {
    let runState = createApprovalState();
    runState.pipe({ type: 'tool.denied', toolCallId: 'call_1', toolName: 'deleteThing' });

    expect(runState.result().state.items[0]).toMatchObject({
      calls: [{ status: 'failed', approval: { decision: 'deny' } }]
    });
  });
});

describe('tool_search items', () => {
  let search = (output?: unknown) => {
    let runState = new AgentRunState();
    runState.pipe({
      type: 'tool.start',
      toolCallId: 'search_1',
      toolName: 'tool_search',
      input: { query: 'list instances' },
      providerExecuted: true
    });
    if (output !== undefined) {
      runState.pipe({
        type: 'tool.done',
        toolCallId: 'search_1',
        toolName: 'tool_search',
        output,
        providerExecuted: true
      });
    }
    return runState.result().state;
  };

  it('creates a tool_search item with the discovered tool names', () => {
    let state = search([
      { type: 'tool_reference', toolName: 'instances_list' },
      { type: 'tool_reference', toolName: 'instances_get' }
    ]);

    expect(state.items).toHaveLength(1);
    expect(state.items[0]).toMatchObject({
      type: 'tool_search',
      toolCallId: 'search_1',
      status: 'completed',
      query: 'list instances',
      results: ['instances_list', 'instances_get']
    });
  });

  it('stays running until the result arrives and marks errors failed', () => {
    expect(search().items[0]).toMatchObject({ status: 'running', results: [] });

    let runState = new AgentRunState();
    runState.pipe({
      type: 'tool.start',
      toolCallId: 's',
      toolName: 'tool_search',
      input: { pattern: 'x' },
      providerExecuted: true
    });
    runState.pipe({
      type: 'tool.error',
      toolCallId: 's',
      toolName: 'tool_search',
      error: 'boom',
      providerExecuted: true
    });

    expect(runState.result().state.items[0]).toMatchObject({ status: 'failed', query: 'x' });
  });

  it('keeps client tools named like the search as regular tools', () => {
    let runState = new AgentRunState();
    runState.pipe({
      type: 'tool.start',
      toolCallId: 'c',
      toolName: 'toolSearchHelper',
      input: {}
    });

    expect(runState.result().state.items[0]?.type).toBe('tool');
  });
});

describe('refused runs', () => {
  let user = { role: 'user' as const, content: 'bad request' };
  let earlier = [
    { role: 'user' as const, content: 'earlier' },
    { role: 'assistant' as const, content: 'earlier reply' }
  ];

  it('shows the refusal text, flags the result and drops the turn from history', () => {
    let runState = new AgentRunState();
    runState.pipe({
      type: 'done',
      result: 'refused',
      messages: [...earlier, user],
      totalUsage: usage
    });
    let result = runState.result();

    expect(result.refused).toBe(true);
    expect(result.status).toBe('completed');
    expect(result.metadata.refused).toBe(true);
    expect(result.state.items.at(-1)).toMatchObject({
      type: 'message',
      status: 'completed',
      message: { role: 'assistant', parts: [{ type: 'text', text: REFUSAL_MESSAGE }] }
    });
    expect(result.serialized.messages.map(([, message]) => message)).toEqual(earlier);
  });

  it('does not flag normal runs', () => {
    let runState = new AgentRunState();
    runState.pipe({ type: 'done', result: 'complete', messages: earlier, totalUsage: usage });

    expect(runState.result().refused).toBe(false);
    expect(runState.result().metadata.refused).toBeUndefined();
  });
});

describe('gateway cost', () => {
  it('accumulates step costs and leaves cost undefined when none was reported', () => {
    let runState = new AgentRunState();
    expect(runState.result().costUsd).toBeUndefined();

    runState.pipe({
      type: 'step.done',
      stepNumber: 1,
      usage,
      finishReason: 'stop',
      costUsd: 0.01
    });
    runState.pipe({
      type: 'step.done',
      stepNumber: 2,
      usage,
      finishReason: 'stop',
      costUsd: 0.02
    });
    runState.pipe({ type: 'step.done', stepNumber: 3, usage, finishReason: 'stop' });

    let result = runState.result();
    expect(result.costUsd).toBeCloseTo(0.03);
    expect(result.metadata.costUsd).toBeCloseTo(0.03);
  });
});

describe('compaction', () => {
  it('records the compaction event item and trims serialized messages before the block', () => {
    let runState = new AgentRunState();
    runState.pipe({ type: 'compaction.start', reason: 'overflow', tokensBefore: 0 });
    runState.pipe({ type: 'compaction.summary', summary: 'Earlier work' });
    runState.pipe({ type: 'compaction.done', tokensBefore: 150_000, tokensAfter: 9_000 });

    let compactionBlock = {
      role: 'assistant' as const,
      content: [
        {
          type: 'text',
          text: 'Earlier work',
          providerOptions: { anthropic: { type: 'compaction' } }
        }
      ]
    };
    runState.pipe({
      type: 'done',
      result: 'complete',
      messages: [
        { role: 'user', content: 'old' },
        { role: 'assistant', content: 'old reply' },
        { role: 'user', content: 'recent' },
        compactionBlock as any,
        { role: 'assistant', content: 'answer' }
      ],
      totalUsage: usage
    });
    let result = runState.result();

    expect(result.state.items[0]).toMatchObject({
      type: 'compaction',
      status: 'completed',
      summary: 'Earlier work',
      tokensBefore: 150_000,
      tokensAfter: 9_000
    });
    expect(result.serialized.messages.map(([, message]) => message)).toEqual([
      { role: 'user', content: 'recent' },
      compactionBlock,
      { role: 'assistant', content: 'answer' }
    ]);
    expect((result.state as State).items).toHaveLength(1);
  });
});
