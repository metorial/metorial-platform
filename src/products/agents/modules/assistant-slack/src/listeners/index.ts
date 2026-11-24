import { db } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { getRequestSlackContext } from '../internal/relay';
import { relaySlackRequestQueue } from '../queues/relayRequest';
import { renameSlackSessionQueue } from '../queues/sessionTitle';

Fabric.listen('assistant.request.created:after', async ({ request, conversation }) => {
  if (conversation.origin != 'slack') return;
  if (!getRequestSlackContext(request.input)) return;

  await relaySlackRequestQueue.add({ requestId: request.id });
});

Fabric.listen('assistant.conversation.title.updated:after', async ({ conversation }) => {
  if (conversation.origin != 'slack' || !conversation.title) return;

  await renameSlackSessionQueue.add({ conversationId: conversation.id });
});

Fabric.listen('slack.link.revoked:after', async ({ link }) => {
  await db.productAssistantSlackConversation.updateMany({
    where: { link: { id: link.id }, activeKey: { not: null } },
    data: { activeKey: null }
  });
});
