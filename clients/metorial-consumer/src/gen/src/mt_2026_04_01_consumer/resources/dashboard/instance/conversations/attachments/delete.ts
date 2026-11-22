import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceConversationsAttachmentsDeleteOutput = {
  object: 'assistant.conversation_attachment';
  id: string;
  kind: 'text' | 'image';
  name: string;
  mediaType: string;
  size: number;
  content?: { encoding: 'utf-8' | 'base64'; data: string } | undefined;
  createdAt: Date;
};

export let mapDashboardInstanceConversationsAttachmentsDeleteOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceConversationsAttachmentsDeleteOutput>(
    ['media_type', 'created_at'],
    1
  );
