import {
  getActionKey,
  getTeamClient,
  registerSlackFeature,
  slackBlockKit,
  respondToSlack,
  resolvedBlocks,
  type SlackFeature
} from '@metorial/module-slack';
import { startFreshDirectConversations } from './internal/conversations';
import { loadReplayEnvelope } from './internal/replay';
import { assistantSlackActionIds, assistantSlackViewIds } from './lib/actions';
import { assistantEventTypes, assistantSlackEventService } from './services/events';
import { assistantSlackInteractionService } from './services/interactions';
import { assistantSlackLinkSettingsService } from './services/linkSettings';

let assistantActionKeys = new Set<string>(Object.values(assistantSlackActionIds));
let assistantViewIds = new Set<string>(Object.values(assistantSlackViewIds));

let { button } = slackBlockKit;

let assistantSlackFeature: SlackFeature = {
  name: 'assistant',

  claimsEvent: envelope => assistantEventTypes.has(envelope.event.type),

  handleEvent: async d => {
    await assistantSlackEventService.handleEvent(d);
  },

  commands: [
    {
      names: ['new', 'reset'],
      help: '`/metorial new` start a new conversation in our direct messages',
      handle: async ({ payload }) => {
        await startFreshDirectConversations({
          slackTeamId: payload.team_id,
          slackUserId: payload.user_id
        });

        let text = 'Okay. Your next direct message starts a new conversation.';
        await respondToSlack(payload.response_url, { text, blocks: resolvedBlocks(text) });
      }
    }
  ],

  claimsInteraction: payload => {
    if (payload.type == 'view_submission' || payload.type == 'view_closed') {
      return !!payload.view && assistantViewIds.has(payload.view.callback_id);
    }

    return (payload.actions ?? []).some(action =>
      assistantActionKeys.has(getActionKey(action.action_id))
    );
  },

  handleInteractionImmediately: async d =>
    await assistantSlackInteractionService.handleImmediately(d),

  handleInteraction: async d => {
    await assistantSlackInteractionService.handle(d);
  },

  replay: async d => {
    let team = await getTeamClient({ slackTeamId: d.slackTeamId });
    if (!team) return false;

    let envelope = await loadReplayEnvelope({
      client: team.client,
      teamId: d.slackTeamId,
      userId: d.slackUserId,
      replay: d.replay
    });
    if (!envelope) return false;

    await assistantSlackEventService.handleEvent({ envelope });
    return true;
  },

  getLinkAttributes: async link => {
    let settings = await assistantSlackLinkSettingsService.find({ link });
    return { implicitFollowUps: settings?.implicitFollowUps ?? true };
  },

  home: {
    intro:
      'Message me to work with Metorial from Slack. I act as the Metorial account you connect, with the same permissions you have in Metorial.',
    linkNote: link => (link.implicitFollowUps ? null : 'Only answers when mentioned'),
    linkActions: link => [
      button({
        text: link.implicitFollowUps
          ? "Don't answer without a mention"
          : 'Answer follow-ups without a mention',
        actionId: assistantSlackActionIds.implicitFollowUps,
        value: { l: link.id, o: link.implicitFollowUps ? 'off' : 'on' },
        cell: link.owner.identifier
      })
    ],
    footerActions: ({ hasLinks }) =>
      hasLinks
        ? [
            button({
              text: 'Start a new conversation',
              actionId: assistantSlackActionIds.startFresh,
              value: {}
            })
          ]
        : []
  }
};

export let registerAssistantSlackFeature = () => registerSlackFeature(assistantSlackFeature);
