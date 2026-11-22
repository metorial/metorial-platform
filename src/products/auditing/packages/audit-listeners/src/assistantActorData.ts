import { Fabric, type FabricEvents } from '@metorial/fabric';
import { auditTrackerService } from '@metorial/module-audit-tracker';
import { recordAuditEventAfterCommit } from './record';

export let recordAssistantPreferenceUpdated = async (
  event: FabricEvents['assistant.preference.updated:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(event.auditScope, 'assistant_preference', 'update', {
      payload: {
        assistantId: event.assistant.id,
        assistantName: event.assistant.name,
        writeApproval: event.preference.writeApproval
      },
      previousPayload: {
        assistantId: event.assistant.id,
        assistantName: event.assistant.name,
        writeApproval: event.previousWriteApproval
      },
      recordedAt
    });
  });
};

Fabric.listen('assistant.preference.updated:after', recordAssistantPreferenceUpdated);
