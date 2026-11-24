import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceConversationsSkillsListOutput = {
  object: 'list';
  items: {
    object: 'assistant.conversation_skill';
    id: string;
    skillId: string;
    name: string;
    description: string | null;
    available: boolean;
    createdAt: Date;
  }[];
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapManagementInstanceConversationsSkillsListOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceConversationsSkillsListOutput>(
    [7, [1, ['skill_id', 'created_at']]],
    1
  );

export type ManagementInstanceConversationsSkillsListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & {};

export let mapManagementInstanceConversationsSkillsListQuery =
  /* @__PURE__ */ createMapper<ManagementInstanceConversationsSkillsListQuery>(
    0
  );
