import { db, type ProductAssistantSlackMessage } from '@metorial/db';
import { ignoreSlackErrors, type SlackClient } from '@metorial/module-slack';

let WORKING_REACTION = 'eyes';

export let addWorkingReaction = async (d: {
  client: SlackClient;
  slackMessage: ProductAssistantSlackMessage;
}) => {
  if (d.slackMessage.reactionAddedAt) return;

  await ignoreSlackErrors(
    d.client.reactions.add({
      channel: d.slackMessage.slackChannelId,
      timestamp: d.slackMessage.slackTs,
      name: WORKING_REACTION
    }),
    ['already_reacted', 'message_not_found', 'channel_not_found', 'not_in_channel']
  );

  await db.productAssistantSlackMessage.update({
    where: { oid: d.slackMessage.oid },
    data: { reactionAddedAt: new Date(), reactionTargetTs: d.slackMessage.slackTs }
  });
};

export let removeWorkingReaction = async (d: {
  client: SlackClient;
  slackMessage: ProductAssistantSlackMessage;
}) => {
  if (!d.slackMessage.reactionAddedAt) return;

  await ignoreSlackErrors(
    d.client.reactions.remove({
      channel: d.slackMessage.slackChannelId,
      timestamp: d.slackMessage.reactionTargetTs ?? d.slackMessage.slackTs,
      name: WORKING_REACTION
    }),
    ['no_reaction', 'message_not_found', 'channel_not_found', 'not_in_channel']
  );

  await db.productAssistantSlackMessage.update({
    where: { oid: d.slackMessage.oid },
    data: { reactionAddedAt: null }
  });
};
