import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceConversationsSkillsAttachOutput = {
  object: 'assistant.conversation_skill';
  id: string;
  skillId: string;
  name: string;
  description: string | null;
  available: boolean;
  createdAt: Date;
};

export let mapDashboardInstanceConversationsSkillsAttachOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceConversationsSkillsAttachOutput>(
    ['skill_id', 'created_at'],
    1
  );

export type DashboardInstanceConversationsSkillsAttachBody = {
  skillId: string;
};

export let mapDashboardInstanceConversationsSkillsAttachBody =
  /* @__PURE__ */ mapObject<DashboardInstanceConversationsSkillsAttachBody>([
    'skill_id'
  ]);
