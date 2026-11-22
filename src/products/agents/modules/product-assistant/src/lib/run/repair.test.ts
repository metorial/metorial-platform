import type { ModelMessage } from 'ai';
import { describe, expect, it } from 'vitest';
import {
  appendToolContent,
  buildApprovalResponseParts,
  completeOpenToolCalls,
  dropLastTurn,
  NEW_MESSAGE_DENIAL_REASON,
  ORPHANED_TOOL_CALL_RESULT,
  repairMessages,
  trimMessagesAtCompaction
} from './repair';

let user = (text: string): ModelMessage => ({ role: 'user', content: text });

let assistantCalling = (...parts: any[]): ModelMessage =>
  ({ role: 'assistant', content: parts }) as ModelMessage;

let call = (toolCallId: string, toolName = 'lookup', extra: object = {}) => ({
  type: 'tool-call',
  toolCallId,
  toolName,
  input: {},
  ...extra
});

let toolMessage = (...parts: any[]): ModelMessage =>
  ({ role: 'tool', content: parts }) as ModelMessage;

let partsOf = (message: ModelMessage | undefined) =>
  (Array.isArray(message?.content) ? message.content : []) as any[];

describe('appendToolContent', () => {
  it('merges into a trailing tool message', () => {
    let messages = [
      user('hi'),
      assistantCalling(call('a')),
      toolMessage({ type: 'tool-result', toolCallId: 'a', toolName: 'lookup', output: {} })
    ];
    let result = appendToolContent(messages, [{ type: 'tool-approval-response' }]);

    expect(result).toHaveLength(3);
    expect(partsOf(result[2]).map(part => part.type)).toEqual([
      'tool-result',
      'tool-approval-response'
    ]);
  });

  it('adds a tool message otherwise', () => {
    let result = appendToolContent([user('hi')], [{ type: 'tool-result' }]);

    expect(result.map(message => message.role)).toEqual(['user', 'tool']);
  });

  it('returns the messages when there is nothing to add', () => {
    let messages = [user('hi')];

    expect(appendToolContent(messages, [])).toBe(messages);
  });
});

describe('completeOpenToolCalls', () => {
  let options = {
    approvalReason: NEW_MESSAGE_DENIAL_REASON,
    orphanOutput: ORPHANED_TOOL_CALL_RESULT
  };

  it('denies open approval requests', () => {
    let messages = [
      user('delete it'),
      assistantCalling(call('a'), {
        type: 'tool-approval-request',
        approvalId: 'ap1',
        toolCallId: 'a'
      })
    ];
    let result = completeOpenToolCalls(messages, options);

    expect(result).toHaveLength(3);
    expect(partsOf(result[2])[0]).toEqual({
      type: 'tool-result',
      toolCallId: 'a',
      toolName: 'lookup',
      output: { type: 'execution-denied', reason: 'User sent a new message instead' }
    });
  });

  it('gives orphaned calls a synthetic result', () => {
    let result = completeOpenToolCalls([user('hi'), assistantCalling(call('a'))], options);

    expect(partsOf(result[2])[0]).toMatchObject({
      toolCallId: 'a',
      output: {
        type: 'text',
        value:
          'Result unknown — the previous run stopped before this call finished. Check the current state before retrying.'
      }
    });
  });

  it('leaves answered calls alone', () => {
    let messages = [
      user('hi'),
      assistantCalling(call('a')),
      toolMessage({ type: 'tool-result', toolCallId: 'a', toolName: 'lookup', output: {} })
    ];

    expect(completeOpenToolCalls(messages, options)).toEqual(messages);
  });

  it('keeps calls whose approval response is pending in the last message', () => {
    let messages = [
      user('delete it'),
      assistantCalling(call('a'), {
        type: 'tool-approval-request',
        approvalId: 'ap1',
        toolCallId: 'a'
      }),
      toolMessage({ type: 'tool-approval-response', approvalId: 'ap1', approved: true })
    ];

    expect(completeOpenToolCalls(messages, options)).toEqual(messages);
  });

  it('drops provider-executed calls that never got a result', () => {
    let messages = [
      user('hi'),
      assistantCalling(
        { type: 'text', text: 'Searching' },
        call('s', 'tool_search', { providerExecuted: true })
      )
    ];
    let result = completeOpenToolCalls(messages, options);

    expect(result).toHaveLength(2);
    expect(partsOf(result[1])).toEqual([{ type: 'text', text: 'Searching' }]);
  });
});

describe('repairMessages', () => {
  it('merges synthetic results into the following tool message', () => {
    let messages = [
      user('go'),
      assistantCalling(call('a'), call('b')),
      toolMessage({ type: 'tool-result', toolCallId: 'a', toolName: 'lookup', output: {} })
    ];
    let result = repairMessages(messages);

    expect(result.map(message => message.role)).toEqual(['user', 'assistant', 'tool']);
    expect(
      partsOf(result[2])
        .map(part => part.toolCallId)
        .sort()
    ).toEqual(['a', 'b']);
  });
});

describe('buildApprovalResponseParts', () => {
  let messages = [
    user('go'),
    assistantCalling(call('a'), {
      type: 'tool-approval-request',
      approvalId: 'ap1',
      toolCallId: 'a'
    })
  ];

  it('builds responses for requests that have no answer yet', () => {
    expect(
      buildApprovalResponseParts(messages, [
        { approvalId: 'ap1', toolCallId: 'a', approved: false, reason: 'No' }
      ])
    ).toEqual([
      { type: 'tool-approval-response', approvalId: 'ap1', approved: false, reason: 'No' }
    ]);
  });

  it('skips delivered and unknown approvals', () => {
    let delivered = [
      ...messages,
      toolMessage({ type: 'tool-result', toolCallId: 'a', toolName: 'lookup', output: {} })
    ];

    expect(
      buildApprovalResponseParts(delivered, [
        { approvalId: 'ap1', toolCallId: 'a', approved: true }
      ])
    ).toEqual([]);
    expect(
      buildApprovalResponseParts(messages, [
        { approvalId: 'zzz', toolCallId: 'z', approved: true }
      ])
    ).toEqual([]);
  });
});

describe('trimMessagesAtCompaction', () => {
  let compaction = assistantCalling({
    type: 'text',
    text: 'summary',
    providerOptions: { anthropic: { type: 'compaction' } }
  });

  it('drops everything before the latest compaction block but keeps the user message', () => {
    let messages = [
      user('one'),
      assistantCalling({ type: 'text', text: 'a' }),
      user('two'),
      compaction,
      user('three')
    ];
    let result = trimMessagesAtCompaction(messages);

    expect(result).toEqual([user('two'), compaction, user('three')]);
  });

  it('keeps messages when there is no compaction block', () => {
    let messages = [user('one'), assistantCalling({ type: 'text', text: 'a' })];

    expect(trimMessagesAtCompaction(messages)).toBe(messages);
  });
});

describe('dropLastTurn', () => {
  it('removes the last user message and everything after it', () => {
    let messages = [
      user('one'),
      assistantCalling({ type: 'text', text: 'a' }),
      user('two'),
      assistantCalling(call('x'))
    ];

    expect(dropLastTurn(messages)).toEqual(messages.slice(0, 2));
    expect(dropLastTurn([assistantCalling(call('x'))])).toEqual([]);
  });
});
