// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';
import { buildGatewayCurl } from './curl';

describe('buildGatewayCurl', () => {
  it('posts the replay body to the dialect route', () => {
    let curl = buildGatewayCurl({
      dialect: 'anthropic_messages',
      body: { model: 'anthropic/claude-sonnet-4.5', max_tokens: 10 },
      inferenceUrl: 'https://gw.example.com/'
    });

    expect(curl).toContain('curl https://gw.example.com/v1/messages \\');
    expect(curl).toContain('-H "Authorization: Bearer $METORIAL_GATEWAY_TOKEN"');
    expect(curl).toContain('"max_tokens": 10');
    expect(curl).not.toContain('x-metorial-metadata');
  });

  it('adds metadata and escapes single quotes', () => {
    let curl = buildGatewayCurl({
      dialect: 'openai_chat',
      body: { messages: [{ role: 'user', content: "it's" }] },
      inferenceUrl: 'https://gw.example.com',
      metadata: { session_id: 'ses_1' }
    })!;

    expect(curl).toContain('/v1/chat/completions');
    expect(curl).toContain(`-H 'x-metorial-metadata: {"session_id":"ses_1"}'`);
    expect(curl).toContain(`it'\\''s`);
  });

  it('returns null when the gateway is not exposed', () => {
    expect(
      buildGatewayCurl({ dialect: 'open_responses', body: {}, inferenceUrl: null })
    ).toBeNull();
  });
});
