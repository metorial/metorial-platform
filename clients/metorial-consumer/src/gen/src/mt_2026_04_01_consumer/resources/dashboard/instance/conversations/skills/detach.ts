import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceConversationsSkillsDetachOutput = {
  object: 'assistant.conversation_skill';
  id: string;
  skillId: string;
  name: string;
  description: string | null;
  available: boolean;
  createdAt: Date;
};

export let mapDashboardInstanceConversationsSkillsDetachOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceConversationsSkillsDetachOutput>(
    ['skill_id', 'created_at'],
    1
  );
