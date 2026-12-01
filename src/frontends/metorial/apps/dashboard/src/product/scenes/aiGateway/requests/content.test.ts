import { describe, expect, it } from 'vitest';
import { normalizeDialectContent } from './content';

describe('normalizeDialectContent', () => {
  it('returns nothing without content', () => {
    expect(normalizeDialectContent('openai_chat', null)).toEqual([]);
  });

  it('normalizes OpenAI chat completions with tools', () => {
    let messages = normalizeDialectContent('openai_chat', {
      request: {
        model: 'openai/gpt-5',
        messages: [
          { role: 'system', content: 'Be brief.' },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'What is in this image?' },
              { type: 'image_url', image_url: { url: 'https://example.com/a.png' } }
            ]
          },
          {
            role: 'assistant',
            content: null,
            tool_calls: [
              {
                id: 'call_1',
                type: 'function',
                function: { name: 'lookup', arguments: '{"q":"cats"}' }
              }
            ]
          },
          { role: 'tool', tool_call_id: 'call_1', content: '{"result":3}' }
        ]
      },
      response: {
        choices: [
          {
            message: {
              role: 'assistant',
              content: 'Three cats.',
              reasoning_content: 'Counted.'
            }
          }
        ]
      }
    });

    expect(messages.map(item => [item.role, item.origin])).toEqual([
      ['system', 'request'],
      ['user', 'request'],
      ['assistant', 'request'],
      ['tool', 'request'],
      ['assistant', 'response']
    ]);
    expect(messages[1].parts).toEqual([
      { type: 'text', text: 'What is in this image?' },
      { type: 'image', url: 'https://example.com/a.png' }
    ]);
    expect(messages[2].parts).toEqual([
      { type: 'tool_call', id: 'call_1', name: 'lookup', input: { q: 'cats' } }
    ]);
    expect(messages[3].parts).toEqual([
      { type: 'tool_result', id: 'call_1', output: { result: 3 }, isError: false }
    ]);
    expect(messages[4].parts).toEqual([
      { type: 'reasoning', text: 'Counted.' },
      { type: 'text', text: 'Three cats.' }
    ]);
  });

  it('normalizes Anthropic messages with system, thinking and tool blocks', () => {
    let messages = normalizeDialectContent('anthropic_messages', {
      request: {
        system: [{ type: 'text', text: 'You are terse.' }],
        messages: [
          { role: 'user', content: 'Weather?' },
          {
            role: 'assistant',
            content: [
              { type: 'tool_use', id: 'tu_1', name: 'weather', input: { city: 'Oslo' } }
            ]
          },
          {
            role: 'user',
            content: [
              { type: 'tool_result', tool_use_id: 'tu_1', content: 'Rain', is_error: false }
            ]
          }
        ]
      },
      response: {
        role: 'assistant',
        content: [
          { type: 'thinking', thinking: 'It rains.' },
          { type: 'text', text: 'Rainy.' }
        ]
      }
    });

    expect(messages.map(item => item.role)).toEqual([
      'system',
      'user',
      'assistant',
      'user',
      'assistant'
    ]);
    expect(messages[2].parts[0]).toEqual({
      type: 'tool_call',
      id: 'tu_1',
      name: 'weather',
      input: { city: 'Oslo' }
    });
    expect(messages[3].parts[0]).toEqual({
      type: 'tool_result',
      id: 'tu_1',
      output: 'Rain',
      isError: false
    });
    expect(messages[4].parts.map(part => part.type)).toEqual(['reasoning', 'text']);
  });

  it('normalizes the Responses API with a string input and function calls', () => {
    let messages = normalizeDialectContent('open_responses', {
      request: { instructions: 'Help.', input: 'Add 2 and 3' },
      response: {
        output: [
          { type: 'reasoning', summary: [{ type: 'summary_text', text: 'Use the tool.' }] },
          { type: 'function_call', call_id: 'fc_1', name: 'add', arguments: '{"a":2,"b":3}' },
          {
            type: 'message',
            role: 'assistant',
            content: [{ type: 'output_text', text: '5' }]
          }
        ]
      }
    });

    expect(messages).toHaveLength(3);
    expect(messages[0]).toMatchObject({ role: 'system', origin: 'request' });
    expect(messages[1]).toMatchObject({
      role: 'user',
      parts: [{ type: 'text', text: 'Add 2 and 3' }]
    });
    expect(messages[2].role).toBe('assistant');
    expect(messages[2].parts).toEqual([
      { type: 'reasoning', text: 'Use the tool.' },
      { type: 'tool_call', id: 'fc_1', name: 'add', input: { a: 2, b: 3 } },
      { type: 'text', text: '5' }
    ]);
  });

  it('handles Responses input items and function call outputs', () => {
    let messages = normalizeDialectContent('open_responses', {
      request: {
        input: [
          { role: 'user', content: [{ type: 'input_text', text: 'Hi' }] },
          { type: 'function_call_output', call_id: 'fc_1', output: 'ok' }
        ]
      },
      response: null
    });

    expect(messages.map(item => item.role)).toEqual(['user', 'tool']);
    expect(messages[1].parts[0]).toMatchObject({ type: 'tool_result', output: 'ok' });
  });

  it('keeps unknown parts visible instead of dropping them', () => {
    let messages = normalizeDialectContent('openai_chat', {
      request: { messages: [{ role: 'user', content: [{ type: 'input_audio', data: 'x' }] }] },
      response: null
    });

    expect(messages[0].parts[0]).toMatchObject({ type: 'other', kind: 'input_audio' });
  });
});
