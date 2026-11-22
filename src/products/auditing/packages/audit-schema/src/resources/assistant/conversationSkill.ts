import { v } from '@lowerdeck/validation';
import { resource } from '../../_lib/resource';

export let assistantConversationSkillAuditResource = resource({
  name: 'assistant_conversation_skill',
  payload: v.typedAny<{
    conversationId: string;
    skillId: string;
    skillName: string;
  }>('assistant_conversation_skill'),
  presenter: undefined,
  actions: {
    create: true,
    delete: true
  }
});
