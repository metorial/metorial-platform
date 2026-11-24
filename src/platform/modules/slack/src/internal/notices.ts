import { slackSettings } from '../env';
import { getCurrentInstancePageUrl } from '../lib/config';
import { signConnectHint } from '../lib/crypto';
import { connectPromptBlocks, noticeBlocks, type SlackBlock } from '../lib/blocks';
import { slackRedis } from '../lib/redis';
import type { SlackClient } from '../lib/slack';

let PROMPT_THROTTLE_SECONDS = 10 * 60;

export type SlackReplyPlace = {
  channel: string;
  threadTs?: string | null;
  user: string;
  ephemeral: boolean;
};

export let postToUser = async (d: {
  client: SlackClient;
  place: SlackReplyPlace;
  text: string;
  blocks?: SlackBlock[];
}) => {
  if (d.place.ephemeral) {
    await d.client.chat.postEphemeral({
      channel: d.place.channel,
      user: d.place.user,
      text: d.text,
      ...(d.place.threadTs ? { thread_ts: d.place.threadTs } : {}),
      ...(d.blocks ? { blocks: d.blocks as any } : {})
    });
    return null;
  }

  let response = await d.client.chat.postMessage({
    channel: d.place.channel,
    text: d.text,
    ...(d.place.threadTs ? { thread_ts: d.place.threadTs } : {}),
    ...(d.blocks ? { blocks: d.blocks as any } : {})
  });

  return response.ts ?? null;
};

export let throttleNotice = async (d: {
  kind: string;
  teamId: string;
  userId: string;
  seconds?: number;
}) =>
  await slackRedis.claim(
    `notice:${d.kind}:${d.teamId}:${d.userId}`,
    d.seconds ?? PROMPT_THROTTLE_SECONDS
  );

export let getConnectUrl = async (d: {
  teamId: string;
  userId: string;
  channelId?: string;
  replay?: string;
}) => {
  let hint = await signConnectHint({
    teamId: d.teamId,
    userId: d.userId,
    channelId: d.channelId,
    replay: d.replay
  });

  return getCurrentInstancePageUrl({ hint });
};

export let getOpenDirectMessageUrl = (d: { teamId: string }) =>
  slackSettings.appId
    ? `https://slack.com/app_redirect?app=${slackSettings.appId}&team=${d.teamId}`
    : null;

export let postConnectPrompt = async (d: {
  client: SlackClient;
  place: SlackReplyPlace;
  teamId: string;
  replay?: string;
  reason?: 'not_linked' | 'revoked';
}) => {
  if (d.place.ephemeral) {
    let allowed = await throttleNotice({
      kind: 'connect',
      teamId: d.teamId,
      userId: d.place.user
    });
    if (!allowed) return;
  }

  let url = await getConnectUrl({
    teamId: d.teamId,
    userId: d.place.user,
    channelId: d.place.channel,
    replay: d.replay
  });

  let text =
    d.reason == 'revoked'
      ? 'Your Metorial account is no longer connected. Connect it again to keep using Metorial in Slack.'
      : 'Connect your Metorial account to use Metorial in Slack. You sign in to Metorial and then confirm your Slack account.';

  await postToUser({
    client: d.client,
    place: d.place,
    text,
    blocks: connectPromptBlocks({ url, text })
  });
};

export let postNotice = async (d: {
  client: SlackClient;
  place: SlackReplyPlace;
  text: string;
  link?: { text: string; url: string } | null;
}) => {
  await postToUser({
    client: d.client,
    place: d.place,
    text: d.text,
    blocks: noticeBlocks({ text: d.text, link: d.link ?? undefined })
  });
};
