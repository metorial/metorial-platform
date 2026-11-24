import { db } from '@metorial/db';
import {
  getSlackThreadKey,
  slackGlobalRepository,
  type SlackSessionStatus
} from '@metorial/multi-region';
import { ignoreSlackErrors, type SlackClient } from '@metorial/module-slack';

let sessionErrors = [
  'not_allowed_token_type',
  'thread_not_found',
  'channel_not_found',
  'not_in_channel',
  'invalid_thread_ts',
  'missing_scope',
  'feature_not_enabled'
];

let computeLocalThreadStatus = async (d: {
  slackTeamId: string;
  slackChannelId: string;
  slackThreadTs: string;
}): Promise<SlackSessionStatus> => {
  let messages = await db.productAssistantSlackMessage.findMany({
    where: {
      slackTeamId: d.slackTeamId,
      slackChannelId: d.slackChannelId,
      slackThreadTs: d.slackThreadTs,
      status: { in: ['queued', 'running', 'waiting'] }
    },
    select: { status: true }
  });

  if (messages.some(message => message.status == 'waiting')) return 'suspended';
  if (messages.length) return 'processing';
  return 'active';
};

export let refreshThreadSessionStatus = async (d: {
  client: SlackClient;
  slackTeamId: string;
  slackChannelId: string;
  slackThreadTs: string | null;
  initiatorUserId?: string;
}) => {
  if (!d.slackThreadTs) return;

  let thread = { ...d, slackThreadTs: d.slackThreadTs };
  let status = await computeLocalThreadStatus(thread);
  let combined = await slackGlobalRepository.setCellThreadStatus({
    key: getSlackThreadKey(thread),
    status
  });
  if (!combined) return;

  await ignoreSlackErrors(
    d.client.apiCall('agents.sessions.setStatus', {
      channel_id: d.slackChannelId,
      thread_ts: d.slackThreadTs,
      status: combined,
      ...(d.initiatorUserId ? { initiator_user_id: d.initiatorUserId } : {})
    }),
    sessionErrors
  );
};

export let renameThreadSession = async (d: {
  client: SlackClient;
  slackTeamId: string;
  slackChannelId: string;
  slackThreadTs: string;
  title: string;
}) => {
  let claimed = await slackGlobalRepository.claimThreadTitle({ key: getSlackThreadKey(d) });
  if (!claimed) return;

  await ignoreSlackErrors(
    d.client.apiCall('agents.sessions.rename', {
      channel_id: d.slackChannelId,
      thread_ts: d.slackThreadTs,
      title: d.title.slice(0, 100)
    }),
    sessionErrors
  );
};
