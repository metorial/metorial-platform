import { describe, expect, it, vi } from 'vitest';
import { encodeReplay } from '../src/internal/replay';

vi.mock('@metorial/module-slack/src/lib/redis', () => ({ slackRedis: {} }));

let { stripBotMention } = await import('../src/lib/context');

let envelope = (event: Record<string, unknown>) =>
  ({ type: 'event_callback', team_id: 'T1', event_id: 'Ev1', event }) as any;

describe('encodeReplay', () => {
  it('encodes mentions and direct messages', () => {
    expect(
      encodeReplay(
        envelope({ type: 'app_mention', channel: 'C1', ts: '1.1', thread_ts: '1.0' })
      )
    ).toBe('m|C1|1.1|1.0');
    expect(
      encodeReplay(envelope({ type: 'message', channel_type: 'im', channel: 'D1', ts: '2.2' }))
    ).toBe('d|D1|2.2|');
  });

  it('does not replay channel messages that never mentioned the agent', () => {
    expect(
      encodeReplay(
        envelope({ type: 'message', channel_type: 'channel', channel: 'C1', ts: '3.3' })
      )
    ).toBeUndefined();
  });
});

describe('stripBotMention', () => {
  it('removes every mention of the bot', () => {
    expect(stripBotMention('<@UBOT> hi <@UBOT|metorial> there', 'UBOT')).toBe('hi  there');
    expect(stripBotMention('<@UOTHER> hi', 'UBOT')).toBe('<@UOTHER> hi');
  });
});
