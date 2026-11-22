import { Fabric, type FabricEvents } from '@metorial/fabric';
import { auditTrackerService } from '@metorial/module-audit-tracker';
import { recordAuditEventAfterCommit } from './record';

export let recordAssistantMessageFeedback = async (
  event: FabricEvents['assistant_message.feedback:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'assistant_message_feedback',
      event.action == 'delete' ? 'delete' : 'update',
      {
        payload: event.feedback,
        recordedAt
      }
    );
  });
};

Fabric.listen('assistant_message.feedback:after', recordAssistantMessageFeedback);
