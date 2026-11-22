import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceConversationsAttachmentsCreateOutput = {
  object: 'assistant.conversation_attachment';
  id: string;
  kind: 'text' | 'image';
  name: string;
  mediaType: string;
  size: number;
  content?: { encoding: 'utf-8' | 'base64'; data: string } | undefined;
  createdAt: Date;
};

export let mapDashboardInstanceConversationsAttachmentsCreateOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceConversationsAttachmentsCreateOutput>(
    ['media_type', 'created_at'],
    1
  );

export type DashboardInstanceConversationsAttachmentsCreateBody = {
  fileId: string;
};

export let mapDashboardInstanceConversationsAttachmentsCreateBody =
  /* @__PURE__ */ mapObject<DashboardInstanceConversationsAttachmentsCreateBody>(
    ['file_id']
  );
