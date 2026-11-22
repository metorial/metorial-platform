import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ConversationsSkillsDetachOutput = {
  object: 'assistant.conversation_skill';
  id: string;
  skillId: string;
  name: string;
  description: string | null;
  available: boolean;
  createdAt: Date;
};

export let mapConversationsSkillsDetachOutput =
  /* @__PURE__ */ mapObject<ConversationsSkillsDetachOutput>(
    ['skill_id', 'created_at'],
    1
  );
