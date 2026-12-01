import { describe, expect, it } from 'vitest';
import { isSessionUsable, sessionKey, toPlaygroundSession } from './sessionKey';

describe('sessionKey', () => {
  it('ignores key order and undefined values', () => {
    expect(
      sessionKey('ins_1', {
        virtualModelId: 'vm_1',
        metadata: { b: '2', a: '1' },
        versionId: undefined
      })
    ).toBe(sessionKey('ins_1', { metadata: { a: '1', b: '2' }, virtualModelId: 'vm_1' }));
  });

  it('changes with the draft, forced signals or instance', () => {
    let base = sessionKey('ins_1', { virtualModelId: 'vm_1' });

    expect(
      sessionKey('ins_1', {
        virtualModelId: 'vm_1',
        forcedSignals: { complexity: { type: 'choice', choice: 'hard' } }
      })
    ).not.toBe(base);
    expect(sessionKey('ins_2', { virtualModelId: 'vm_1' })).not.toBe(base);
  });
});

describe('isSessionUsable', () => {
  let now = Date.parse('2026-11-24T10:00:00Z');

  it('renews when less than two minutes remain', () => {
    expect(isSessionUsable({ expiresAt: new Date(now + 10 * 60_000) }, now)).toBe(true);
    expect(isSessionUsable({ expiresAt: new Date(now + 119_000) }, now)).toBe(false);
    expect(isSessionUsable(null, now)).toBe(false);
  });
});

describe('toPlaygroundSession', () => {
  it('picks the chat completions path', () => {
    expect(
      toPlaygroundSession({
        object: 'ai_gateway.playground_session',
        token: 'tok',
        expiresAt: new Date(0),
        inferenceUrl: 'https://gw.example.com',
        createdAt: new Date(0),
        dialects: [
          { dialect: 'anthropic_messages', path: '/v1/messages' },
          { dialect: 'openai_chat', path: '/v1/chat/completions' }
        ]
      })
    ).toEqual({
      token: 'tok',
      expiresAt: new Date(0),
      inferenceUrl: 'https://gw.example.com',
      chatPath: '/v1/chat/completions'
    });
  });
});
