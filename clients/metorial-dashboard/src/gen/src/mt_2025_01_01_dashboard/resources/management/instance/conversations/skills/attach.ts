import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceConversationsSkillsAttachOutput = {
  object: 'assistant.conversation_skill';
  id: string;
  skillId: string;
  name: string;
  description: string | null;
  available: boolean;
  createdAt: Date;
};

export let mapManagementInstanceConversationsSkillsAttachOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceConversationsSkillsAttachOutput>(
    ['skill_id', 'created_at'],
    1
  );

export type ManagementInstanceConversationsSkillsAttachBody = {
  skillId: string;
};

export let mapManagementInstanceConversationsSkillsAttachBody =
  /* @__PURE__ */ mapObject<ManagementInstanceConversationsSkillsAttachBody>([
    'skill_id'
  ]);
