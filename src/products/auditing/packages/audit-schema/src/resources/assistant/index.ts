import { resourceSet } from '../../_lib/resource';
import { assistantPreferenceAuditResource } from './actorData';
import { assistantConversationAttachmentAuditResource } from './conversationAttachment';
import { assistantConversationSkillAuditResource } from './conversationSkill';
import { assistantMessageFeedbackAuditResource } from './messageFeedback';
import {
  assistantConversationAuditResource,
  assistantProjectAuditResource,
  assistantProjectFileAuditResource,
  assistantProjectSkillAuditResource,
  assistantScopedFileAuditResource
} from './project';

export let assistantResources = resourceSet({
  assistant_preference: assistantPreferenceAuditResource,
  assistant_conversation: assistantConversationAuditResource,
  assistant_conversation_skill: assistantConversationSkillAuditResource,
  assistant_conversation_attachment: assistantConversationAttachmentAuditResource,
  assistant_message_feedback: assistantMessageFeedbackAuditResource,
  assistant_project: assistantProjectAuditResource,
  assistant_project_file: assistantProjectFileAuditResource,
  assistant_project_skill: assistantProjectSkillAuditResource,
  assistant_scoped_file: assistantScopedFileAuditResource
});
