import { db } from '@metorial/db';
import { createLock } from '@metorial/lock';
import { restoreAssistantAccess, type AssistantAccessClaims } from '../lib/definitions/access';
import { publishConversationQueueChanged } from '../lib/run/queueEvents';

let drainLock = createLock({ name: 'pa/conversation-queue-drain' });

export let drainConversationQueue = async (d: { conversationOid: bigint }) =>
  await drainLock.usingLock(
    d.conversationOid.toString(),
    async () => {
      let conversation = await db.productAssistantConversation.findUnique({
        where: { oid: d.conversationOid },
        include: { project: true, instance: true }
      });
      if (!conversation) return null;

      let active = await db.productAssistantRequest.findFirst({
        where: {
          conversationOid: conversation.oid,
          status: { in: ['pending', 'waiting_for_user'] }
        },
        select: { oid: true }
      });
      if (active) return null;

      let next = await db.productAssistantQueuedMessage.findFirst({
        where: { conversationOid: conversation.oid },
        include: { resourceActor: true, model: true },
        orderBy: [{ position: 'asc' }, { oid: 'asc' }]
      });
      if (!next) return null;

      await db.productAssistantQueuedMessage.delete({ where: { oid: next.oid } });

      let { productAssistantRequestService } = await import('../services/request');

      try {
        let access = next.access
          ? await restoreAssistantAccess({
              project: conversation.project,
              instance: conversation.instance,
              claims: next.access as unknown as AssistantAccessClaims
            })
          : undefined;

        return await productAssistantRequestService.createAssistantRequest({
          project: conversation.project,
          instance: conversation.instance,
          actor: next.resourceActor,
          access,
          conversation,
          input: {
            message: { parts: next.parts },
            modelId: next.model?.id,
            context: next.context ?? undefined
          }
        });
      } finally {
        await publishConversationQueueChanged(conversation.id);
      }
    },
    { durationMs: 30_000, acquisitionTimeoutMs: 15_000 }
  );
