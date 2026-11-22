import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceConversationsAttachmentsDeleteOutput = {
  object: 'assistant.conversation_attachment';
  id: string;
  kind: 'text' | 'image';
  name: string;
  mediaType: string;
  size: number;
  createdAt: Date;
};

export let mapDashboardInstanceConversationsAttachmentsDeleteOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceConversationsAttachmentsDeleteOutput>(
    ['media_type', 'created_at'],
    1
  );
