import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceConversationsAttachmentsListOutput = {
  object: 'list';
  items: {
    object: 'assistant.conversation_attachment';
    id: string;
    kind: 'text' | 'image';
    name: string;
    mediaType: string;
    size: number;
    content?: { encoding: 'utf-8' | 'base64'; data: string } | undefined;
    createdAt: Date;
  }[];
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapManagementInstanceConversationsAttachmentsListOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceConversationsAttachmentsListOutput>(
    [7, [1, ['media_type', 'created_at']]],
    1
  );

export type ManagementInstanceConversationsAttachmentsListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & {};

export let mapManagementInstanceConversationsAttachmentsListQuery =
  /* @__PURE__ */ createMapper<ManagementInstanceConversationsAttachmentsListQuery>(
    0
  );
