import { describe, expect, it } from 'vitest';
import { buildChatBody, shortenDataUrls, toMetadata } from './request';

describe('buildChatBody', () => {
  it('streams with usage and includes only the parameters that are set', () => {
    expect(
      buildChatBody({
        model: 'openai/gpt-5-mini',
        systemPrompt: '  Be brief. ',
        turns: [
          { role: 'user', text: 'Hi' },
          { role: 'assistant', text: 'Hello!' },
          { role: 'user', text: 'Again' }
        ],
        params: { temperature: 0, maxOutputTokens: 256, reasoningEffort: null }
      })
    ).toEqual({
      model: 'openai/gpt-5-mini',
      messages: [
        { role: 'system', content: 'Be brief.' },
        { role: 'user', content: 'Hi' },
        { role: 'assistant', content: 'Hello!' },
        { role: 'user', content: 'Again' }
      ],
      temperature: 0,
      max_completion_tokens: 256,
      stream: true,
      stream_options: { include_usage: true }
    });
  });

  it('sends images as image_url parts and drops empty assistant turns', () => {
    let body = buildChatBody({
      model: 'm',
      turns: [
        { role: 'assistant', text: '' },
        {
          role: 'user',
          text: 'What is this?',
          images: [
            {
              id: '1',
              name: 'a.png',
              mediaType: 'image/png',
              dataUrl: 'data:image/png;base64,AA'
            }
          ]
        }
      ],
      params: { reasoningEffort: 'high' },
      tools: [{ type: 'function', function: { name: 't', parameters: {} } }],
      stream: false
    });

    expect(body).toEqual({
      model: 'm',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: 'What is this?' },
            { type: 'image_url', image_url: { url: 'data:image/png;base64,AA' } }
          ]
        }
      ],
      reasoning_effort: 'high',
      tools: [{ type: 'function', function: { name: 't', parameters: {} } }]
    });
  });
});

describe('shortenDataUrls', () => {
  it('shortens long base64 data URLs anywhere in the body', () => {
    let long = `data:image/png;base64,${'A'.repeat(100)}`;

    expect(
      shortenDataUrls({
        messages: [{ content: [{ image_url: { url: long } }, 'data:x;base64,AA'] }]
      })
    ).toEqual({
      messages: [
        { content: [{ image_url: { url: 'data:image/png;base64,…' } }, 'data:x;base64,AA'] }
      ]
    });
  });
});

describe('toMetadata', () => {
  it('trims keys and drops empty ones', () => {
    expect(
      toMetadata([
        { key: ' session_id ', value: 'ses_1' },
        { key: '', value: 'x' }
      ])
    ).toEqual({ session_id: 'ses_1' });
    expect(toMetadata([{ key: ' ', value: '' }])).toBeNull();
  });
});
