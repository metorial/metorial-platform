import type { SlackClient, SlackEventEnvelope, SlackFile } from '@metorial/module-slack';

/**
 * A replay points at the Slack message itself rather than at stored state, so whichever cell
 * ends up owning the user's link can fetch the message again and answer it.
 */
export let encodeReplay = (envelope: SlackEventEnvelope) => {
  let event = envelope.event as {
    type: string;
    channel?: string;
    channel_type?: string;
    ts?: string;
    thread_ts?: string;
  };
  if (!event.channel || !event.ts) return undefined;

  let kind = event.type == 'app_mention' ? 'm' : event.channel_type == 'im' ? 'd' : null;
  if (!kind) return undefined;

  return [kind, event.channel, event.ts, event.thread_ts ?? ''].join('|');
};

let decodeReplay = (replay: string) => {
  let [kind, channel, ts, threadTs] = replay.split('|');
  if ((kind != 'm' && kind != 'd') || !channel || !ts) return null;

  return { kind, channel, ts, threadTs: threadTs || null };
};

export let loadReplayEnvelope = async (d: {
  client: SlackClient;
  teamId: string;
  userId: string;
  replay: string;
}): Promise<SlackEventEnvelope | null> => {
  let reference = decodeReplay(d.replay);
  if (!reference) return null;

  let response =
    reference.threadTs && reference.threadTs != reference.ts
      ? await d.client.conversations.replies({
          channel: reference.channel,
          ts: reference.threadTs,
          oldest: reference.ts,
          latest: reference.ts,
          inclusive: true,
          limit: 1
        })
      : await d.client.conversations.history({
          channel: reference.channel,
          oldest: reference.ts,
          latest: reference.ts,
          inclusive: true,
          limit: 1
        });

  let message = (response.messages ?? []).find(message => message.ts == reference.ts) as
    | { ts: string; user?: string; text?: string; thread_ts?: string; files?: SlackFile[] }
    | undefined;
  if (!message || message.user != d.userId) return null;

  return {
    type: 'event_callback',
    team_id: d.teamId,
    event_id: `replay:${reference.channel}:${reference.ts}`,
    event:
      reference.kind == 'm'
        ? {
            type: 'app_mention',
            channel: reference.channel,
            user: message.user,
            text: message.text,
            ts: message.ts,
            thread_ts: message.thread_ts,
            files: message.files
          }
        : {
            type: 'message',
            channel: reference.channel,
            channel_type: 'im',
            user: message.user,
            text: message.text,
            ts: message.ts,
            thread_ts: message.thread_ts,
            files: message.files
          }
  };
};
