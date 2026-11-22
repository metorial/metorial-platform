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

export let recordAssistantFileDeleted = async (
  event: FabricEvents['assistant.file.deleted:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(event.auditScope, 'assistant_file', 'delete', {
      payload: {
        id: event.file.id,
        assistantId: event.assistant.id,
        assistantName: event.assistant.name,
        area: event.file.area,
        path: event.file.path,
        byteSize: event.file.byteSize
      },
      recordedAt
    });
  });
};

Fabric.listen('assistant.preference.updated:after', recordAssistantPreferenceUpdated);
Fabric.listen('assistant.file.deleted:after', recordAssistantFileDeleted);
