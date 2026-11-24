import { db } from '@metorial/db';
import { createQueue } from '@metorial/queue';
import { getInstallationClient } from '@metorial/module-slack';
import { renameThreadSession } from '../internal/session';

export let renameSlackSessionQueue = createQueue<{ conversationId: string }>({
  name: 'pas/slack/session-title',
  workerOpts: { concurrency: 10 }
});

export let renameSlackSessionQueueProcessor = renameSlackSessionQueue.process(async data => {
  let slackConversation = await db.productAssistantSlackConversation.findFirst({
    where: { conversation: { id: data.conversationId } },
    include: { conversation: true, link: { include: { installation: true } } }
  });
  if (!slackConversation?.slackThreadTs || !slackConversation.conversation.title) return;
  if (slackConversation.link.installation.status != 'active') return;

  await renameThreadSession({
    client: await getInstallationClient(slackConversation.link.installation),
    slackTeamId: slackConversation.slackTeamId,
    slackChannelId: slackConversation.slackChannelId,
    slackThreadTs: slackConversation.slackThreadTs,
    title: slackConversation.conversation.title
  });
});
