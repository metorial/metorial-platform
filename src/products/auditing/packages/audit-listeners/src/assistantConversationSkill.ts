import { Fabric, type FabricEvents } from '@metorial/fabric';
import { auditTrackerService } from '@metorial/module-audit-tracker';
import { recordAuditEventAfterCommit } from './record';

let toPayload = (
  event:
    | FabricEvents['assistant.conversation.skill.attached:after']
    | FabricEvents['assistant.conversation.skill.detached:after']
) => ({
  conversationId: event.conversation.id,
  skillId: event.skill.id,
  skillName: event.skill.name
});

export let recordAssistantConversationSkillAttached = async (
  event: FabricEvents['assistant.conversation.skill.attached:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'assistant_conversation_skill',
      'create',
      { payload: toPayload(event), recordedAt }
    );
  });
};

export let recordAssistantConversationSkillDetached = async (
  event: FabricEvents['assistant.conversation.skill.detached:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'assistant_conversation_skill',
      'delete',
      { payload: toPayload(event), recordedAt }
    );
  });
};

Fabric.listen(
  'assistant.conversation.skill.attached:after',
  recordAssistantConversationSkillAttached
);
Fabric.listen(
  'assistant.conversation.skill.detached:after',
  recordAssistantConversationSkillDetached
);
