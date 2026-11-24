import { Service } from '@lowerdeck/service';
import { db } from '@metorial/db';
import { productAssistantRequestService } from '@metorial/module-product-assistant';
import {
  containsMention,
  getLocalLink,
  getSlackOrganizationConfig,
  getTeamClient,
  postNotice,
  slackRedis,
  throttleNotice,
  type SlackAppMentionEvent,
  type SlackClient,
  type SlackEvent,
  type SlackEventEnvelope,
  type SlackMessageEvent
} from '@metorial/module-slack';
import {
  deploymentIdentifier,
  getSlackThreadKey,
  slackGlobalRepository
} from '@metorial/multi-region';
import { acceptSlackTurn } from '../internal/turn';
import { classifyFollowUp } from '../lib/classifier';
import { fetchThreadContext, getSlackUserName, replaceMentions } from '../lib/context';
import { assistantSlackLinkSettingsService } from './linkSettings';

let IMPLICIT_CHECKS_PER_HOUR = 20;
let CLASSIFIER_CONTEXT_MESSAGES = 15;

let allowedSubtypes = new Set(['file_share', 'thread_broadcast']);

let isPersonMessage = (event: SlackMessageEvent | SlackAppMentionEvent) => {
  if (!event.user || event.bot_id || event.edited) return false;
  if ('subtype' in event && event.subtype && !allowedSubtypes.has(event.subtype)) return false;
  return true;
};

let isExternal = (
  envelope: SlackEventEnvelope,
  event: SlackMessageEvent | SlackAppMentionEvent
) =>
  envelope.is_ext_shared_channel === true ||
  (!!event.user_team && event.user_team != envelope.team_id);

let getThreadTs = (event: { ts: string; thread_ts?: string }) =>
  event.thread_ts && event.thread_ts != event.ts ? event.thread_ts : null;

export let assistantEventTypes = new Set<string>([
  'message',
  'app_mention',
  'agent_session_stopped',
  'agent_session_title_changed'
]);

class AssistantSlackEventServiceImpl {
  async handleEvent(d: { envelope: SlackEventEnvelope }) {
    let { envelope } = d;
    let event = envelope.event as SlackEvent;

    switch (event.type) {
      case 'message':
        return await this.handleMessage(envelope, event);
      case 'app_mention':
        return await this.handleMention(envelope, event);
      case 'agent_session_stopped':
        return await this.handleSessionStopped(envelope, event);
      case 'agent_session_title_changed': {
        let channel = event.channel ?? event.channel_id;
        if (!channel || !event.thread_ts) return;
        await slackGlobalRepository.claimThreadTitle({
          key: getSlackThreadKey({
            slackTeamId: envelope.team_id,
            slackChannelId: channel,
            slackThreadTs: event.thread_ts
          })
        });
        return;
      }
    }
  }

  private async refuseExternal(d: {
    envelope: SlackEventEnvelope;
    event: SlackMessageEvent | SlackAppMentionEvent;
  }) {
    let team = await getTeamClient({ slackTeamId: d.envelope.team_id });
    if (!team || !d.event.user) return;

    let allowed = await throttleNotice({
      kind: 'external',
      teamId: d.envelope.team_id,
      userId: d.event.user,
      seconds: 24 * 60 * 60
    });
    if (!allowed) return;

    await postNotice({
      client: team.client,
      place: {
        channel: d.event.channel,
        threadTs: getThreadTs(d.event) ?? d.event.ts,
        user: d.event.user,
        ephemeral: !d.event.channel.startsWith('D')
      },
      text: "The Metorial Agent can't be used in conversations shared with other organizations."
    });
  }

  private async handleMessage(envelope: SlackEventEnvelope, event: SlackMessageEvent) {
    if (!isPersonMessage(event)) return;

    let team = await getTeamClient({ slackTeamId: envelope.team_id });
    if (!team || event.user == team.installation.slackBotUserId) return;

    if (event.channel_type == 'im') {
      if (isExternal(envelope, event)) {
        await this.refuseExternal({ envelope, event });
        return;
      }

      await acceptSlackTurn({
        envelope,
        teamId: envelope.team_id,
        channel: event.channel,
        userId: event.user!,
        ts: event.ts,
        threadTs: getThreadTs(event),
        text: event.text ?? '',
        files: event.files ?? [],
        location: 'direct_message',
        implicit: false
      });
      return;
    }

    let threadTs = getThreadTs(event);
    if (!threadTs) return;
    if (containsMention(event.text, team.installation.slackBotUserId)) return;
    if (isExternal(envelope, event)) return;

    await this.handleFollowUp({
      envelope,
      event,
      threadTs,
      botUserId: team.installation.slackBotUserId,
      botId: team.installation.slackBotId,
      client: team.client
    });
  }

  private async handleMention(envelope: SlackEventEnvelope, event: SlackAppMentionEvent) {
    if (!isPersonMessage(event)) return;
    if (event.channel.startsWith('D')) return;

    if (isExternal(envelope, event)) {
      await this.refuseExternal({ envelope, event });
      return;
    }

    await acceptSlackTurn({
      envelope,
      teamId: envelope.team_id,
      channel: event.channel,
      userId: event.user!,
      ts: event.ts,
      threadTs: getThreadTs(event),
      text: event.text ?? '',
      files: event.files ?? [],
      location: 'channel',
      implicit: false
    });
  }

  private async handleFollowUp(d: {
    envelope: SlackEventEnvelope;
    event: SlackMessageEvent;
    threadTs: string;
    botUserId: string;
    botId: string | null;
    client: SlackClient;
  }) {
    let teamId = d.envelope.team_id;
    let userId = d.event.user!;
    let key = getSlackThreadKey({
      slackTeamId: teamId,
      slackChannelId: d.event.channel,
      slackThreadTs: d.threadTs
    });

    if (!(await slackGlobalRepository.isThreadEligibleForFollowUps({ key }))) return;
    if (await slackRedis.getJson<boolean>(`quiet:${key}:${userId}`)) return;

    let selection = await slackGlobalRepository.resolveSelectedLink({
      slackTeamId: teamId,
      slackUserId: userId
    });
    if (selection.type != 'selected') return;
    if (selection.link.owner.identifier != deploymentIdentifier) return;

    let link = await getLocalLink({ linkId: selection.link.id });
    if (!link || link.status != 'active') return;

    let config = await getSlackOrganizationConfig(link.organization);
    if (config.assistant.access != 'everywhere' || !config.assistant.followUpsWithoutMention) {
      return;
    }

    let settings = await assistantSlackLinkSettingsService.get({ link });
    if (!settings.implicitFollowUps) return;

    if (
      !(await slackGlobalRepository.consumeImplicitCheck({
        key,
        maxPerHour: IMPLICIT_CHECKS_PER_HOUR
      }))
    ) {
      return;
    }

    let history = await fetchThreadContext({
      client: d.client,
      channel: d.event.channel,
      threadTs: d.threadTs,
      beforeTs: d.event.ts
    });

    let thread = [];
    for (let message of history.slice(-CLASSIFIER_CONTEXT_MESSAGES)) {
      let isAgent = message.user == d.botUserId || (!!d.botId && message.botId == d.botId);
      thread.push({
        author: isAgent ? ('agent' as const) : ('person' as const),
        name: isAgent
          ? 'Agent'
          : message.user
            ? await getSlackUserName({ client: d.client, teamId, userId: message.user })
            : 'App',
        text: await replaceMentions({
          client: d.client,
          teamId,
          text: message.text,
          botUserId: d.botUserId
        })
      });
    }

    let decision = await classifyFollowUp({
      thread,
      latest: {
        name: await getSlackUserName({ client: d.client, teamId, userId }),
        text: await replaceMentions({
          client: d.client,
          teamId,
          text: d.event.text ?? '',
          botUserId: d.botUserId
        })
      }
    });
    if (!decision.shouldRespond) return;

    await acceptSlackTurn({
      envelope: d.envelope,
      teamId,
      channel: d.event.channel,
      userId,
      ts: d.event.ts,
      threadTs: d.threadTs,
      text: d.event.text ?? '',
      files: d.event.files ?? [],
      location: 'channel',
      implicit: true
    });
  }

  private async handleSessionStopped(
    envelope: SlackEventEnvelope,
    event: Extract<SlackEvent, { type: 'agent_session_stopped' }>
  ) {
    let channel = event.channel ?? event.channel_id;
    if (!channel) return;

    let conversations = await db.productAssistantSlackConversation.findMany({
      where: {
        slackTeamId: envelope.team_id,
        slackChannelId: channel,
        ...(event.thread_ts ? { slackThreadTs: event.thread_ts } : {}),
        ...(event.user ? { slackUserId: event.user } : {}),
        messages: { some: { status: { in: ['queued', 'running', 'waiting'] } } }
      },
      include: { conversation: true }
    });

    for (let slackConversation of conversations) {
      await productAssistantRequestService.cancelActiveAssistantRequest({
        conversation: slackConversation.conversation
      });

      await db.productAssistantSlackMessage.updateMany({
        where: {
          slackConversationOid: slackConversation.oid,
          status: { in: ['queued', 'waiting'] }
        },
        data: { status: 'cancelled' }
      });
    }
  }
}

export let assistantSlackEventService = Service.create(
  'assistantSlackEventService',
  () => new AssistantSlackEventServiceImpl()
).build();
