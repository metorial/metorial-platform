import type { ProductAssistantSlackConversation } from '@metorial/db';
import { postToUser, type SlackClient, type SlackReplyPlace } from '@metorial/module-slack';
import { approvalBlocks, questionBlocks } from '../lib/blocks';
import type { RenderedState } from '../lib/render';

export let getConversationPlace = (
  slackConversation: Pick<
    ProductAssistantSlackConversation,
    'kind' | 'slackChannelId' | 'slackThreadTs' | 'slackUserId'
  >
): SlackReplyPlace => ({
  channel: slackConversation.slackChannelId,
  threadTs: slackConversation.slackThreadTs,
  user: slackConversation.slackUserId,
  ephemeral: slackConversation.kind == 'channel_thread'
});

export let postPendingCards = async (d: {
  client: SlackClient;
  slackConversation: ProductAssistantSlackConversation;
  rendered: RenderedState;
  assistantMessageId: string;
  actingAs?: string | null;
}) => {
  let place = getConversationPlace(d.slackConversation);

  for (let approval of d.rendered.approvals) {
    await postToUser({
      client: d.client,
      place,
      text: `${approval.title} needs your approval`,
      blocks: approvalBlocks({
        approval,
        slackConversationId: d.slackConversation.id,
        assistantMessageId: d.assistantMessageId,
        actingAs: d.actingAs
      })
    });
  }

  for (let pending of d.rendered.questions) {
    for (let [index, question] of pending.questions.entries()) {
      await postToUser({
        client: d.client,
        place,
        text: question.title,
        blocks: questionBlocks({
          question,
          index,
          total: pending.questions.length,
          slackConversationId: d.slackConversation.id,
          assistantMessageId: d.assistantMessageId,
          toolCallId: pending.toolCallId,
          actingAs: d.actingAs
        })
      });
    }
  }
};
