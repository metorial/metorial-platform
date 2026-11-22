import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ConversationsAttachmentsCreateOutput = {
  object: 'assistant.conversation_attachment';
  id: string;
  kind: 'text' | 'image';
  name: string;
  mediaType: string;
  size: number;
  content?: { encoding: 'utf-8' | 'base64'; data: string } | undefined;
  createdAt: Date;
};

export let mapConversationsAttachmentsCreateOutput =
  /* @__PURE__ */ mapObject<ConversationsAttachmentsCreateOutput>(
    ['media_type', 'created_at'],
    1
  );

export type ConversationsAttachmentsCreateBody = { fileId: string };

export let mapConversationsAttachmentsCreateBody =
  /* @__PURE__ */ mapObject<ConversationsAttachmentsCreateBody>(['file_id']);
