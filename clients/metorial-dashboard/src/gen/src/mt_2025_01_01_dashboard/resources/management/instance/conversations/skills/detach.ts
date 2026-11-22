import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceConversationsSkillsDetachOutput = {
  object: 'assistant.conversation_skill';
  id: string;
  skillId: string;
  name: string;
  description: string | null;
  available: boolean;
  createdAt: Date;
};

export let mapManagementInstanceConversationsSkillsDetachOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceConversationsSkillsDetachOutput>(
    ['skill_id', 'created_at'],
    1
  );
