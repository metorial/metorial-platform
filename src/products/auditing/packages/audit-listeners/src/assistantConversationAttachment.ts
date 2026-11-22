import { Fabric, type FabricEvents } from '@metorial/fabric';
import { auditTrackerService } from '@metorial/module-audit-tracker';
import { recordAuditEventAfterCommit } from './record';

let toPayload = (
  event:
    | FabricEvents['assistant.conversation.attachment.created:after']
    | FabricEvents['assistant.conversation.attachment.deleted:after']
) => ({
  conversationId: event.conversation.id,
  attachmentId: event.attachment.id,
  fileId: event.attachment.fileId,
  name: event.attachment.name,
  kind: event.attachment.kind,
  mediaType: event.attachment.mediaType,
  byteSize: event.attachment.byteSize
});

export let recordAssistantConversationAttachmentCreated = async (
  event: FabricEvents['assistant.conversation.attachment.created:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'assistant_conversation_attachment',
      'create',
      { payload: toPayload(event), recordedAt }
    );
  });
};

export let recordAssistantConversationAttachmentDeleted = async (
  event: FabricEvents['assistant.conversation.attachment.deleted:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'assistant_conversation_attachment',
      'delete',
      { payload: toPayload(event), recordedAt }
    );
  });
};

Fabric.listen(
  'assistant.conversation.attachment.created:after',
  recordAssistantConversationAttachmentCreated
);
Fabric.listen(
  'assistant.conversation.attachment.deleted:after',
  recordAssistantConversationAttachmentDeleted
);
