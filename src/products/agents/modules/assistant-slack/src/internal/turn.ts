import { db, ID, type ProductAssistantSlackMessage } from '@metorial/db';
import {
  productAssistantQueueService,
  productAssistantRequestService,
  type DashboardSlackContext,
  type InputMessage
} from '@metorial/module-product-assistant';
import { deploymentIdentifier, slackGlobalRepository } from '@metorial/multi-region';
import {
  getConnectUrl,
  getLinkLabel,
  getLocalLink,
  getOpenDirectMessageUrl,
  getServiceErrorCode,
  getServiceErrorMessage,
  getSlackOrganizationConfig,
  getTeamClient,
  linkPickerBlocks,
  decryptBotToken,
  postConnectPrompt,
  postNotice,
  postToUser,
  slackRedis,
  throttleNotice,
  touchLink,
  type SlackClient,
  type SlackEventEnvelope,
  type SlackFile,
  type SlackReplyPlace
} from '@metorial/module-slack';
import { assistantSlackLinkSettingsService } from '../services/linkSettings';
import {
  fetchChannelContext,
  fetchThreadContext,
  renderSlackContext,
  replaceMentions,
  stripBotMention
} from '../lib/context';
import { resolveLinkAccess } from './access';
import { ingestSlackFiles } from './attachments';
import { markConversationActivity, resolveSlackConversation } from './conversations';
import { addWorkingReaction, removeWorkingReaction } from './reactions';
import { encodeReplay } from './replay';

let CHANNEL_NAME_TTL_SECONDS = 60 * 60;
let NOTICE_THROTTLE_SECONDS = 24 * 60 * 60;

export type SlackTurn = {
  envelope: SlackEventEnvelope;
  teamId: string;
  channel: string;
  userId: string;
  ts: string;
  threadTs: string | null;
  text: string;
  files: SlackFile[];
  location: 'direct_message' | 'channel';
  implicit: boolean;
};

let isUniqueViolation = (error: unknown) =>
  !!error &&
  typeof error == 'object' &&
  'code' in error &&
  (error as { code?: string }).code == 'P2002';

let getChannelName = async (d: { client: SlackClient; teamId: string; channel: string }) => {
  let cacheKey = `channel:${d.teamId}:${d.channel}`;
  let cached = await slackRedis.getJson<string>(cacheKey);
  if (cached) return cached;

  try {
    let response = await d.client.conversations.info({ channel: d.channel });
    let name = response.channel?.name;
    if (name) await slackRedis.setJson(cacheKey, name, CHANNEL_NAME_TTL_SECONDS);
    return name ?? undefined;
  } catch {
    return undefined;
  }
};

let postPicker = async (d: {
  client: SlackClient;
  turn: SlackTurn;
  place: SlackReplyPlace;
  links: { id: string; label: string; owner: { identifier: string } }[];
}) => {
  let replay = encodeReplay(d.turn.envelope);
  let connectUrl = await getConnectUrl({ teamId: d.turn.teamId, userId: d.turn.userId });

  await postToUser({
    client: d.client,
    place: d.place,
    text: 'Choose which Metorial account should answer.',
    blocks: linkPickerBlocks({
      links: d.links.map(link => ({
        id: link.id,
        cell: link.owner.identifier,
        label: link.label,
        selected: false
      })),
      connectUrl,
      replay
    })
  });
};

let buildRejectionNotice = (rejected: { name: string; reason: string }[]) =>
  `I couldn't use ${rejected.length == 1 ? 'this file' : 'these files'}:\n${rejected
    .map(file => `• *${file.name}*: ${file.reason}`)
    .join('\n')}`;

export let acceptSlackTurn = async (turn: SlackTurn) => {
  let team = await getTeamClient({ slackTeamId: turn.teamId });
  if (!team) return { type: 'no_installation' as const };

  let { client, installation } = team;

  let kind =
    turn.location == 'direct_message'
      ? turn.threadTs
        ? ('dm_thread' as const)
        : ('dm_main' as const)
      : ('channel_thread' as const);
  let replyThreadTs = kind == 'dm_main' ? null : (turn.threadTs ?? turn.ts);

  let place: SlackReplyPlace = {
    channel: turn.channel,
    threadTs: replyThreadTs,
    user: turn.userId,
    ephemeral: turn.location == 'channel'
  };

  let selection = await slackGlobalRepository.resolveSelectedLink({
    slackTeamId: turn.teamId,
    slackUserId: turn.userId
  });

  if (selection.type == 'none') {
    if (!turn.implicit) {
      await postConnectPrompt({
        client,
        place,
        teamId: turn.teamId,
        replay: encodeReplay(turn.envelope)
      });
    }
    return { type: 'not_linked' as const };
  }

  if (selection.type == 'ambiguous') {
    if (!turn.implicit) await postPicker({ client, turn, place, links: selection.links });
    return { type: 'ambiguous' as const };
  }

  if (selection.link.owner.identifier != deploymentIdentifier) {
    console.warn(
      `[assistant-slack] turn for link ${selection.link.id} reached cell ${deploymentIdentifier}, owned by ${selection.link.owner.identifier}`
    );
    return { type: 'wrong_cell' as const };
  }

  let link = await getLocalLink({ linkId: selection.link.id });
  if (!link) {
    if (!turn.implicit) await postConnectPrompt({ client, place, teamId: turn.teamId });
    return { type: 'not_linked' as const };
  }

  let resolved = await resolveLinkAccess({ link });
  if (resolved.type == 'revoked') {
    if (!turn.implicit) {
      await postConnectPrompt({
        client,
        place,
        teamId: turn.teamId,
        replay: encodeReplay(turn.envelope),
        reason: 'revoked'
      });
    }
    return { type: 'revoked' as const };
  }

  if (resolved.type == 'assistant_disabled') {
    if (
      !turn.implicit &&
      (await throttleNotice({
        kind: 'assistant_disabled',
        teamId: turn.teamId,
        userId: turn.userId,
        seconds: NOTICE_THROTTLE_SECONDS
      }))
    ) {
      await postNotice({
        client,
        place,
        text: resolved.reducedSubprocessors
          ? 'The Metorial Agent is not available for this project because it uses reduced subprocessors.'
          : 'The Metorial Agent is turned off for this project.'
      });
    }
    return { type: 'disabled' as const };
  }

  let access = resolved.value;
  let config = await getSlackOrganizationConfig(link.organization);

  if (config.assistant.access == 'disabled') {
    if (
      !turn.implicit &&
      (await throttleNotice({
        kind: 'org_disabled',
        teamId: turn.teamId,
        userId: turn.userId,
        seconds: NOTICE_THROTTLE_SECONDS
      }))
    ) {
      await postNotice({
        client,
        place,
        text: `${link.organization.name} has turned off the Metorial Agent in Slack.`
      });
      await assistantSlackLinkSettingsService.markDisabledNoticeSent({ link });
    }
    return { type: 'disabled' as const };
  }

  if (turn.location == 'channel' && config.assistant.access == 'direct_messages') {
    if (
      !turn.implicit &&
      (await throttleNotice({ kind: 'dm_only', teamId: turn.teamId, userId: turn.userId }))
    ) {
      let url = getOpenDirectMessageUrl({ teamId: turn.teamId });
      await postNotice({
        client,
        place,
        text: `${link.organization.name} only allows the Metorial Agent in direct messages. Message me there instead.`,
        link: url ? { text: 'Open direct message', url } : null
      });
    }
    return { type: 'disabled' as const };
  }

  if (turn.implicit) {
    let settings = await assistantSlackLinkSettingsService.get({ link });
    if (!config.assistant.followUpsWithoutMention || !settings.implicitFollowUps) {
      return { type: 'ignored' as const };
    }
  }

  let { slackConversation, created, switchedFrom } = await resolveSlackConversation({
    target: {
      kind,
      slackTeamId: turn.teamId,
      slackChannelId: turn.channel,
      slackThreadTs: replyThreadTs,
      slackUserId: turn.userId
    },
    access
  });

  let slackMessage: ProductAssistantSlackMessage;
  try {
    slackMessage = await db.productAssistantSlackMessage.create({
      data: {
        id: await ID.generateId('productAssistantSlackMessage'),
        status: 'queued',
        slackTeamId: turn.teamId,
        slackChannelId: turn.channel,
        slackTs: turn.ts,
        slackThreadTs: replyThreadTs,
        slackUserId: turn.userId,
        implicit: turn.implicit,
        replyMode: kind == 'dm_main' ? 'placeholder' : 'stream',
        slackConversationOid: slackConversation.oid
      }
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { type: 'duplicate' as const };
    throw error;
  }

  await addWorkingReaction({ client, slackMessage });
  slackMessage = await db.productAssistantSlackMessage.findUniqueOrThrow({
    where: { oid: slackMessage.oid }
  });

  let label = getLinkLabel(link);

  if (switchedFrom) {
    await postToUser({
      client,
      place,
      text: `Continuing as ${label} in a new conversation.`
    });
  }

  if (replyThreadTs) {
    await slackGlobalRepository.touchThread({
      slackTeamId: turn.teamId,
      slackChannelId: turn.channel,
      slackThreadTs: replyThreadTs,
      followUps: kind == 'channel_thread'
    });
  }

  let contextMessages: Awaited<ReturnType<typeof fetchThreadContext>> = [];
  if (kind == 'channel_thread') {
    contextMessages = turn.threadTs
      ? await fetchThreadContext({
          client,
          channel: turn.channel,
          threadTs: turn.threadTs,
          afterTs: slackConversation.lastContextTs,
          beforeTs: turn.ts
        })
      : await fetchChannelContext({ client, channel: turn.channel, beforeTs: turn.ts });
  } else if (kind == 'dm_thread' && created) {
    contextMessages = await fetchThreadContext({
      client,
      channel: turn.channel,
      threadTs: turn.threadTs!,
      beforeTs: turn.ts
    });
  }

  if (contextMessages.length) {
    let ownReplies = await db.productAssistantSlackMessage.findMany({
      where: { slackConversationOid: slackConversation.oid, replyTs: { not: null } },
      select: { replyTs: true }
    });
    let ownReplyTs = new Set(ownReplies.map(reply => reply.replyTs));
    contextMessages = contextMessages.filter(message => !ownReplyTs.has(message.ts));
  }

  let contextText = await renderSlackContext({
    client,
    teamId: turn.teamId,
    botUserId: installation.slackBotUserId,
    botId: installation.slackBotId,
    messages: contextMessages
  });

  let attachments = await ingestSlackFiles({
    files: turn.files,
    botToken: await decryptBotToken({
      installationId: installation.id,
      encrypted: installation.encryptedBotToken
    }),
    slackMessage,
    conversation: slackConversation.conversation,
    access
  });

  if (attachments.rejected.length) {
    await postToUser({ client, place, text: buildRejectionNotice(attachments.rejected) });
  }

  let text = (
    await replaceMentions({
      client,
      teamId: turn.teamId,
      text: stripBotMention(turn.text, installation.slackBotUserId),
      botUserId: installation.slackBotUserId
    })
  ).trim();

  if (!text && !attachments.attachmentIds.length) {
    await db.productAssistantSlackMessage.update({
      where: { oid: slackMessage.oid },
      data: { status: 'completed' }
    });
    await removeWorkingReaction({ client, slackMessage });
    return { type: 'empty' as const };
  }

  let message: InputMessage = {
    parts: [
      ...(contextText ? [{ type: 'text' as const, text: contextText }] : []),
      ...(text ? [{ type: 'text' as const, text }] : []),
      ...attachments.attachmentIds.map(attachmentId => ({
        type: 'attachment' as const,
        attachmentId
      }))
    ]
  };

  let links = await slackGlobalRepository.listUserLinks({
    slackTeamId: turn.teamId,
    slackUserId: turn.userId
  });

  let slackContext: DashboardSlackContext = {
    location:
      kind == 'dm_main'
        ? 'direct_message'
        : kind == 'dm_thread'
          ? 'direct_message_thread'
          : 'channel_thread',
    channelName:
      kind == 'channel_thread'
        ? await getChannelName({ client, teamId: turn.teamId, channel: turn.channel })
        : undefined,
    actingAs: links.length > 1 ? label : undefined,
    slackMessageId: slackMessage.id
  };

  await db.productAssistantSlackMessage.updateMany({
    where: {
      slackConversationOid: slackConversation.oid,
      status: 'waiting',
      oid: { not: slackMessage.oid }
    },
    data: { status: 'cancelled' }
  });

  let submit = {
    project: access.project,
    instance: access.instance,
    actor: access.actor,
    access: access.access,
    conversation: slackConversation.conversation,
    input: { message, context: { slack: slackContext } }
  };

  try {
    try {
      await productAssistantRequestService.createAssistantRequest(submit);
    } catch (error) {
      if (getServiceErrorCode(error) != 'conflict') throw error;
      await productAssistantQueueService.createQueuedMessage(submit);
    }
  } catch (error) {
    let reason = getServiceErrorMessage(error);
    if (!reason) throw error;

    await db.productAssistantSlackMessage.update({
      where: { oid: slackMessage.oid },
      data: { status: 'failed' }
    });
    await removeWorkingReaction({ client, slackMessage });
    await postToUser({ client, place, text: `I couldn't start on that: ${reason}` });

    return { type: 'failed' as const };
  }

  await markConversationActivity({ slackConversation, lastContextTs: turn.ts });
  await touchLink(link);

  return { type: 'accepted' as const, slackMessageId: slackMessage.id };
};
