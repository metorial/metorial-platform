import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ConversationsSkillsAttachOutput = {
  object: 'assistant.conversation_skill';
  id: string;
  skillId: string;
  name: string;
  description: string | null;
  available: boolean;
  createdAt: Date;
};

export let mapConversationsSkillsAttachOutput =
  /* @__PURE__ */ mapObject<ConversationsSkillsAttachOutput>(
    ['skill_id', 'created_at'],
    1
  );

export type ConversationsSkillsAttachBody = { skillId: string };

export let mapConversationsSkillsAttachBody =
  /* @__PURE__ */ mapObject<ConversationsSkillsAttachBody>(['skill_id']);
