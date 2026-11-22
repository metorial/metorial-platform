import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceConversationsAttachmentsCreateOutput = {
  object: 'assistant.conversation_attachment';
  id: string;
  kind: 'text' | 'image';
  name: string;
  mediaType: string;
  size: number;
  content?: { encoding: 'utf-8' | 'base64'; data: string } | undefined;
  createdAt: Date;
};

export let mapManagementInstanceConversationsAttachmentsCreateOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceConversationsAttachmentsCreateOutput>(
    ['media_type', 'created_at'],
    1
  );

export type ManagementInstanceConversationsAttachmentsCreateBody = {
  fileId: string;
};

export let mapManagementInstanceConversationsAttachmentsCreateBody =
  /* @__PURE__ */ mapObject<ManagementInstanceConversationsAttachmentsCreateBody>(
    ['file_id']
  );
