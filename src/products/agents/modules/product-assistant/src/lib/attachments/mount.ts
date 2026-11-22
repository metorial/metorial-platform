import type { ProductAssistantConversation, ResourceActor } from '@metorial/db';
import { db } from '@metorial/db';
import type { FileContent, IFileSystem } from 'just-bash';
import { productAssistantConversationAttachmentService } from '../../services/attachment';
import { InMemoryFs } from '../sandbox/bash';
import { loadAttachmentContent } from './content';
import { attachmentMountPath } from './path';

let mutatingMethods = new Set([
  'writeFile',
  'writeFileSync',
  'writeFileLazy',
  'appendFile',
  'mkdir',
  'mkdirSync',
  'createExclusive',
  'rm',
  'cp',
  'mv',
  'chmod',
  'symlink',
  'link',
  'utimes'
]);

export type AttachmentMountEntry = {
  id: string;
  path: string;
  name: string;
  kind: 'text' | 'image';
  mediaType: string;
  size: number;
};

export class AttachmentsFsError extends Error {
  code = 'EROFS';
}

export let createReadOnlyFs = (inner: IFileSystem, label: string): IFileSystem =>
  new Proxy(inner, {
    get(target, property, receiver) {
      let value = Reflect.get(target, property, receiver);
      if (typeof value != 'function') return value;

      if (typeof property == 'string' && mutatingMethods.has(property)) {
        return (...args: unknown[]) => {
          let error = new AttachmentsFsError(
            `EROFS: ${label} is read-only, ${property} '${String(args[0])}'`
          );
          if (property.endsWith('Sync')) throw error;

          return Promise.reject(error);
        };
      }

      return value.bind(target);
    }
  });

export let createAttachmentsMount = async (d: {
  conversation: ProductAssistantConversation;
  actor: Pick<ResourceActor, 'oid'>;
  messageChainIds: string[];
}): Promise<{ fs: IFileSystem; entries: AttachmentMountEntry[] }> => {
  let attachments = (
    await productAssistantConversationAttachmentService.listForHistory({
      conversation: d.conversation,
      messageIds: d.messageChainIds
    })
  ).filter(attachment => attachment.createdByResourceActorOid === d.actor.oid);

  let inner = new InMemoryFs();
  let entries: AttachmentMountEntry[] = [];

  for (let attachment of attachments) {
    let path = attachmentMountPath(attachment.name);

    inner.writeFileLazy(`/${attachment.name}`, async (): Promise<FileContent> => {
      let content = await loadAttachmentContent(attachment);

      return content.kind == 'text' ? content.text : content.data;
    });

    entries.push({
      id: attachment.id,
      path,
      name: attachment.name,
      kind: attachment.kind,
      mediaType: attachment.mediaType,
      size: attachment.byteSize
    });
  }

  return { fs: createReadOnlyFs(inner, 'the attachments folder'), entries };
};

export let createAttachmentImageLoader =
  (d: {
    entries: AttachmentMountEntry[];
    conversation: Pick<ProductAssistantConversation, 'oid'>;
  }) =>
  async (name: string) => {
    let entry = d.entries.find(item => item.name == name || item.path == name);
    if (!entry || entry.kind != 'image') {
      throw new Error(`Attachment "${name}" is not an attached image.`);
    }

    let attachment = await db.productAssistantConversationAttachment.findFirstOrThrow({
      where: { id: entry.id, conversationOid: d.conversation.oid },
      include: { file: true }
    });
    let content = await loadAttachmentContent(attachment);
    if (content.kind != 'image') throw new Error(`Attachment "${name}" is not an image.`);

    return { mediaType: content.mediaType, data: content.data };
  };
