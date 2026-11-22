import { db } from '@metorial/db';
import type { ProductAssistantConversation } from '@metorial/db';
import type { ModelMessage } from 'ai';
import { loadAttachmentContent } from './content';
import {
  attachmentNeedsContent,
  collectAttachmentReferences,
  expandAttachmentContent,
  type AttachmentContent
} from './model';

export type AttachmentContentLoader = (
  attachmentIds: string[]
) => Promise<Map<string, AttachmentContent | null>>;

export let createAttachmentContentLoader = (
  conversation: Pick<ProductAssistantConversation, 'oid'>
): AttachmentContentLoader => {
  let cache = new Map<string, Promise<AttachmentContent | null>>();

  let load = async (attachmentId: string) => {
    let attachment =
      (await db.productAssistantConversationAttachment.findFirst({
        where: { id: attachmentId, conversationOid: conversation.oid },
        include: { file: true }
      })) ??
      (await db.productAssistantProjectFile.findFirst({
        where: {
          id: attachmentId,
          assistantProject: {
            status: 'active',
            conversations: { some: { oid: conversation.oid } }
          }
        },
        include: { file: true }
      }));
    if (!attachment) return null;

    try {
      return await loadAttachmentContent(attachment);
    } catch {
      return null;
    }
  };

  return async attachmentIds => {
    for (let attachmentId of attachmentIds) {
      if (!cache.has(attachmentId)) cache.set(attachmentId, load(attachmentId));
    }

    let entries = await Promise.all(
      attachmentIds.map(
        async attachmentId => [attachmentId, await cache.get(attachmentId)!] as const
      )
    );

    return new Map(entries);
  };
};

export let hydrateAttachmentParts = async (d: {
  messages: ModelMessage[];
  conversation: Pick<ProductAssistantConversation, 'oid'>;
  loader?: AttachmentContentLoader;
}): Promise<ModelMessage[]> => {
  let references = collectAttachmentReferences(d.messages).filter(attachmentNeedsContent);
  let loader = d.loader ?? createAttachmentContentLoader(d.conversation);
  let contents = references.length
    ? await loader(references.map(reference => reference.attachmentId))
    : new Map<string, AttachmentContent | null>();

  return expandAttachmentContent(d.messages, contents);
};
