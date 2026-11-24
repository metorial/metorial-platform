import { slackRedis } from '@metorial/module-slack/src/lib/redis';
import type { SlackClient } from '@metorial/module-slack/src/lib/slack';

let CHANNEL_CONTEXT_MESSAGES = 30;
let CHANNEL_CONTEXT_WINDOW_SECONDS = 24 * 60 * 60;
let THREAD_CONTEXT_MESSAGES = 200;
let CONTEXT_MAX_CHARS = 20_000;
let USER_NAME_TTL_SECONDS = 24 * 60 * 60;

export type SlackContextMessage = {
  ts: string;
  user?: string;
  botId?: string;
  text: string;
  fileNames: string[];
};

type RawMessage = {
  ts?: string;
  user?: string;
  bot_id?: string;
  subtype?: string;
  text?: string;
  files?: { name?: string; title?: string }[];
};

let toContextMessage = (message: RawMessage): SlackContextMessage | null => {
  if (!message.ts) return null;
  if (
    message.subtype &&
    !['file_share', 'thread_broadcast', 'bot_message'].includes(message.subtype)
  ) {
    return null;
  }

  return {
    ts: message.ts,
    user: message.user,
    botId: message.bot_id,
    text: message.text ?? '',
    fileNames: (message.files ?? []).map(file => file.name ?? file.title ?? '').filter(Boolean)
  };
};

export let fetchChannelContext = async (d: {
  client: SlackClient;
  channel: string;
  beforeTs: string;
}) => {
  let oldest = Math.max(0, Number(d.beforeTs) - CHANNEL_CONTEXT_WINDOW_SECONDS);

  let response = await d.client.conversations.history({
    channel: d.channel,
    latest: d.beforeTs,
    oldest: oldest.toFixed(6),
    inclusive: false,
    limit: CHANNEL_CONTEXT_MESSAGES
  });

  return ((response.messages ?? []) as RawMessage[])
    .map(toContextMessage)
    .filter((message): message is SlackContextMessage => !!message)
    .reverse();
};

export let fetchThreadContext = async (d: {
  client: SlackClient;
  channel: string;
  threadTs: string;
  afterTs?: string | null;
  beforeTs: string;
}) => {
  let messages: SlackContextMessage[] = [];
  let cursor: string | undefined;

  do {
    let response = await d.client.conversations.replies({
      channel: d.channel,
      ts: d.threadTs,
      ...(d.afterTs ? { oldest: d.afterTs } : {}),
      latest: d.beforeTs,
      inclusive: false,
      limit: 100,
      cursor
    });

    for (let raw of (response.messages ?? []) as RawMessage[]) {
      let message = toContextMessage(raw);
      if (!message) continue;
      if (d.afterTs && Number(message.ts) <= Number(d.afterTs)) continue;
      if (Number(message.ts) >= Number(d.beforeTs)) continue;
      messages.push(message);
    }

    cursor = response.response_metadata?.next_cursor || undefined;
  } while (cursor && messages.length < THREAD_CONTEXT_MESSAGES);

  return messages.slice(-THREAD_CONTEXT_MESSAGES);
};

export let getSlackUserName = async (d: {
  client: SlackClient;
  teamId: string;
  userId: string;
}) => {
  let cacheKey = `user:${d.teamId}:${d.userId}`;
  let cached = await slackRedis.getJson<string>(cacheKey);
  if (cached) return cached;

  try {
    let response = await d.client.users.info({ user: d.userId });
    let name =
      response.user?.profile?.display_name ||
      response.user?.profile?.real_name ||
      response.user?.real_name ||
      response.user?.name ||
      d.userId;

    await slackRedis.setJson(cacheKey, name, USER_NAME_TTL_SECONDS);
    return name;
  } catch {
    return d.userId;
  }
};

export let replaceMentions = async (d: {
  client: SlackClient;
  teamId: string;
  text: string;
  botUserId: string;
}) => {
  let ids = [
    ...new Set([...d.text.matchAll(/<@([UW][A-Z0-9]+)(?:\|[^>]*)?>/g)].map(m => m[1]!))
  ];
  let names = new Map<string, string>();

  for (let id of ids) {
    names.set(
      id,
      id == d.botUserId
        ? 'Metorial Agent'
        : await getSlackUserName({ client: d.client, teamId: d.teamId, userId: id })
    );
  }

  return d.text
    .replace(/<@([UW][A-Z0-9]+)(?:\|[^>]*)?>/g, (_, id: string) => `@${names.get(id) ?? id}`)
    .replace(/<#[CG][A-Z0-9]+\|([^>]*)>/g, '#$1')
    .replace(/<!(here|channel|everyone)>/g, '@$1')
    .replace(/<(https?:[^|>]+)\|([^>]+)>/g, '$2 ($1)')
    .replace(/<(https?:[^>]+)>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
};

export let stripBotMention = (text: string, botUserId: string) =>
  text.replace(new RegExp(`<@${botUserId}(\\|[^>]*)?>`, 'g'), '').trim();

export let renderSlackContext = async (d: {
  client: SlackClient;
  teamId: string;
  botUserId: string;
  botId?: string | null;
  messages: SlackContextMessage[];
}) => {
  if (!d.messages.length) return null;

  let lines: string[] = [];
  for (let message of d.messages) {
    let isAgent = message.user == d.botUserId || (!!d.botId && message.botId == d.botId);
    let author = isAgent
      ? 'Metorial Agent'
      : message.user
        ? await getSlackUserName({ client: d.client, teamId: d.teamId, userId: message.user })
        : 'An app';

    let text = await replaceMentions({
      client: d.client,
      teamId: d.teamId,
      text: message.text,
      botUserId: d.botUserId
    });
    let files = message.fileNames.length ? ` [shared ${message.fileNames.join(', ')}]` : '';
    let time = new Date(Number(message.ts) * 1000)
      .toISOString()
      .slice(0, 16)
      .replace('T', ' ');

    lines.push(`[${time} UTC] ${author}: ${text}${files}`);
  }

  let body = lines.join('\n');
  if (body.length > CONTEXT_MAX_CHARS) body = `…${body.slice(-CONTEXT_MAX_CHARS)}`;

  return `<slack_context>\n${body}\n</slack_context>`;
};
