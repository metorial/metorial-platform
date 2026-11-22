import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceConversationsAttachmentsGetOutput = {
  object: 'assistant.conversation_attachment';
  id: string;
  kind: 'text' | 'image';
  name: string;
  mediaType: string;
  size: number;
  content?: { encoding: 'utf-8' | 'base64'; data: string } | undefined;
  createdAt: Date;
};

export let mapManagementInstanceConversationsAttachmentsGetOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceConversationsAttachmentsGetOutput>(
    ['media_type', 'created_at'],
    1
  );
