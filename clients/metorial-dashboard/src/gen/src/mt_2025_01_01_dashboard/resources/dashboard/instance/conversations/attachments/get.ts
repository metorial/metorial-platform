import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceConversationsAttachmentsGetOutput = {
  object: 'assistant.conversation_attachment';
  id: string;
  kind: 'text' | 'image';
  name: string;
  mediaType: string;
  size: number;
  createdAt: Date;
  content?: { encoding: 'utf-8' | 'base64'; data: string } | undefined;
};

export let mapDashboardInstanceConversationsAttachmentsGetOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceConversationsAttachmentsGetOutput>(
    ['media_type', 'created_at'],
    1
  );
