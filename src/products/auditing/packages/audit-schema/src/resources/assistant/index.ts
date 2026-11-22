import { resourceSet } from '../../_lib/resource';
import { assistantFileAuditResource, assistantPreferenceAuditResource } from './actorData';
import { assistantConversationAttachmentAuditResource } from './conversationAttachment';
import { assistantConversationSkillAuditResource } from './conversationSkill';

export let assistantResources = resourceSet({
  assistant_preference: assistantPreferenceAuditResource,
  assistant_file: assistantFileAuditResource,
  assistant_conversation_skill: assistantConversationSkillAuditResource,
  assistant_conversation_attachment: assistantConversationAttachmentAuditResource
});
