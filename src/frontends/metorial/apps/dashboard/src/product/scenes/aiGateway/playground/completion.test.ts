import { describe, expect, it } from 'vitest';
import {
  applyCompletionEvent,
  createCompletionState,
  hasCompletionOutput
} from './completion';

let chunk = (delta: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    object: 'chat.completion.chunk',
    model: 'openai/gpt-5-mini',
    choices: [{ index: 0, delta, finish_reason: null }],
    ...extra
  });

let run = (events: string[]) => events.reduce(applyCompletionEvent, createCompletionState());

describe('applyCompletionEvent', () => {
  it('accumulates content and reasoning deltas', () => {
    let state = run([
      chunk({ role: 'assistant', content: '' }),
      chunk({ reasoning_content: 'Think' }),
      chunk({ reasoning_content: 'ing.' }),
      chunk({ content: 'Hel' }),
      chunk({ content: 'lo' })
    ]);

    expect(state.text).toBe('Hello');
    expect(state.reasoning).toBe('Thinking.');
    expect(state.model).toBe('openai/gpt-5-mini');
  });

  it('merges tool call fragments by index', () => {
    let state = run([
      chunk({
        tool_calls: [
          {
            index: 0,
            id: 'call_1',
            type: 'function',
            function: { name: 'lookup', arguments: '' }
          }
        ]
      }),
      chunk({ tool_calls: [{ index: 0, function: { arguments: '{"id":' } }] }),
      chunk({
        tool_calls: [{ index: 1, id: 'call_2', function: { name: 'other', arguments: '{}' } }]
      }),
      chunk({ tool_calls: [{ index: 0, function: { arguments: '"a"}' } }] })
    ]);

    expect(state.toolCalls).toEqual([
      { index: 0, id: 'call_1', name: 'lookup', arguments: '{"id":"a"}' },
      { index: 1, id: 'call_2', name: 'other', arguments: '{}' }
    ]);
  });

  it('reads the finish reason, the usage chunk and the cost', () => {
    let state = run([
      chunk({ content: 'Hi' }),
      JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] }),
      JSON.stringify({
        choices: [],
        usage: {
          prompt_tokens: 12,
          completion_tokens: 30,
          prompt_tokens_details: { cached_tokens: 4 },
          completion_tokens_details: { reasoning_tokens: 10 },
          cost: 0.00042
        }
      }),
      '[DONE]'
    ]);

    expect(state.finishReason).toBe('stop');
    expect(state.usage).toEqual({
      inputTokens: 12,
      outputTokens: 30,
      reasoningTokens: 10,
      cachedTokens: 4,
      costUsd: 0.00042
    });
    expect(state.done).toBe(true);
  });

  it('leaves the cost null when the gateway does not price the response', () => {
    let state = run([
      JSON.stringify({ choices: [], usage: { prompt_tokens: 1, completion_tokens: 2 } })
    ]);
    expect(state.usage?.costUsd).toBeNull();
  });

  it('turns a mid-stream error event into an error', () => {
    let state = run([
      chunk({ content: 'Partial' }),
      JSON.stringify({
        error: { message: 'Anthropic timed out.', type: 'api_error', code: 'upstream_timeout' }
      })
    ]);

    expect(state.text).toBe('Partial');
    expect(state.error).toMatchObject({ kind: 'upstream', code: 'upstream_timeout' });
    expect(state.done).toBe(true);
  });

  it('ignores malformed data', () => {
    let initial = createCompletionState();
    expect(applyCompletionEvent(initial, 'not json')).toBe(initial);
    expect(applyCompletionEvent(initial, '42')).toBe(initial);
  });
});

describe('hasCompletionOutput', () => {
  it('is true once any text, reasoning or tool call arrived', () => {
    expect(hasCompletionOutput(createCompletionState())).toBe(false);
    expect(hasCompletionOutput(run([chunk({ reasoning_content: '.' })]))).toBe(true);
  });
});
