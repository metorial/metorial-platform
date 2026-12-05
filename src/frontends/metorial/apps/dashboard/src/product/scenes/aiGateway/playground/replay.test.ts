import { describe, expect, it } from 'vitest';
import { fromReplayBody } from './replay';

describe('fromReplayBody', () => {
  it('converts an OpenAI chat body and drops the final assistant turn', () => {
    let conversation = fromReplayBody('openai_chat', {
      model: 'smart-router',
      temperature: 0.2,
      max_tokens: 512,
      reasoning_effort: 'low',
      messages: [
        { role: 'system', content: 'Be brief.' },
        {
          role: 'user',
          content: [
            { type: 'text', text: 'What is this?' },
            { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AA' } }
          ]
        },
        { role: 'assistant', content: 'A chart.' },
        { role: 'tool', content: 'ignored', tool_call_id: 'x' },
        { role: 'user', content: 'Explain it.' },
        { role: 'assistant', content: 'It shows…' }
      ]
    });

    expect(conversation?.model).toBe('smart-router');
    expect(conversation?.systemPrompt).toBe('Be brief.');
    expect(conversation?.params).toEqual({
      temperature: 0.2,
      maxOutputTokens: 512,
      reasoningEffort: 'low'
    });
    expect(conversation?.turns).toMatchObject([
      { role: 'user', text: 'What is this?', images: [{ mediaType: 'image/jpeg' }] },
      { role: 'assistant', text: 'A chart.' },
      { role: 'user', text: 'Explain it.' }
    ]);
  });

  it('converts an Anthropic Messages body', () => {
    let conversation = fromReplayBody('anthropic_messages', {
      model: 'anthropic/claude-sonnet-4.5',
      system: [{ type: 'text', text: 'You help.' }],
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'BB' } },
            { type: 'text', text: 'Describe' }
          ]
        }
      ]
    });

    expect(conversation).toMatchObject({
      model: 'anthropic/claude-sonnet-4.5',
      systemPrompt: 'You help.',
      params: { maxOutputTokens: 1024, temperature: null, reasoningEffort: null },
      turns: [
        { role: 'user', text: 'Describe', images: [{ dataUrl: 'data:image/png;base64,BB' }] }
      ]
    });
  });

  it('converts a Responses body with string input and instructions', () => {
    expect(
      fromReplayBody('open_responses', {
        model: 'openai/gpt-5',
        instructions: 'Answer in French.',
        input: 'Hello',
        max_output_tokens: 100,
        reasoning: { effort: 'medium' }
      })
    ).toMatchObject({
      systemPrompt: 'Answer in French.',
      turns: [{ role: 'user', text: 'Hello' }],
      params: { maxOutputTokens: 100, reasoningEffort: 'medium' }
    });
  });

  it('reads Responses message items and skips other item types', () => {
    expect(
      fromReplayBody('open_responses', {
        model: 'm',
        input: [
          { role: 'user', content: [{ type: 'input_text', text: 'Hi' }] },
          { type: 'function_call', name: 'x', arguments: '{}' },
          {
            type: 'message',
            role: 'assistant',
            content: [{ type: 'output_text', text: 'Yo' }]
          }
        ]
      })?.turns
    ).toEqual([{ role: 'user', text: 'Hi', images: [] }]);
  });

  it('returns null without a body', () => {
    expect(fromReplayBody('openai_chat', null)).toBeNull();
  });
});
