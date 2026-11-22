import { Fabric, type FabricEvents } from '@metorial/fabric';
import { auditTrackerService } from '@metorial/module-audit-tracker';
import { recordAuditEventAfterCommit } from './record';

let projectPayload = (
  project: FabricEvents['assistant.project.created:after']['assistantProject']
) => ({
  id: project.id,
  name: project.name,
  description: project.description,
  instructionsLength: project.instructionsLength
});

let filePayload = (event: FabricEvents['assistant.project.file.created:after']) => ({
  assistantProjectId: event.assistantProject.id,
  id: event.file.id,
  fileId: event.file.fileId,
  name: event.file.name,
  kind: event.file.kind,
  mediaType: event.file.mediaType,
  byteSize: event.file.byteSize
});

let skillPayload = (event: FabricEvents['assistant.project.skill.attached:after']) => ({
  assistantProjectId: event.assistantProject.id,
  skillId: event.skill.id,
  skillName: event.skill.name
});

export let recordAssistantProjectCreated = async (
  event: FabricEvents['assistant.project.created:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(event.auditScope, 'assistant_project', 'create', {
      payload: projectPayload(event.assistantProject),
      recordedAt
    });
  });
};

export let recordAssistantProjectUpdated = async (
  event: FabricEvents['assistant.project.updated:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(event.auditScope, 'assistant_project', 'update', {
      payload: projectPayload(event.assistantProject),
      previousPayload: projectPayload(event.previousAssistantProject),
      recordedAt
    });
  });
};

export let recordAssistantProjectDeleted = async (
  event: FabricEvents['assistant.project.deleted:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(event.auditScope, 'assistant_project', 'delete', {
      payload: { ...projectPayload(event.assistantProject), counts: event.counts },
      recordedAt
    });
  });
};

export let recordAssistantProjectFileCreated = async (
  event: FabricEvents['assistant.project.file.created:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'assistant_project_file',
      'create',
      { payload: filePayload(event), recordedAt }
    );
  });
};

export let recordAssistantProjectFileDeleted = async (
  event: FabricEvents['assistant.project.file.deleted:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'assistant_project_file',
      'delete',
      { payload: filePayload(event), recordedAt }
    );
  });
};

export let recordAssistantProjectSkillAttached = async (
  event: FabricEvents['assistant.project.skill.attached:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'assistant_project_skill',
      'create',
      { payload: skillPayload(event), recordedAt }
    );
  });
};

export let recordAssistantProjectSkillDetached = async (
  event: FabricEvents['assistant.project.skill.detached:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'assistant_project_skill',
      'delete',
      { payload: skillPayload(event), recordedAt }
    );
  });
};

export let recordAssistantProjectScopedFileDeleted = async (
  event: FabricEvents['assistant.project.scoped_file.deleted:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'assistant_scoped_file',
      'delete',
      {
        payload: {
          ...event.scopedFile,
          assistantProjectId: event.assistantProject.id,
          conversationId: null
        },
        recordedAt
      }
    );
  });
};

export let recordAssistantMemoryScopedFileDeleted = async (
  event: FabricEvents['assistant.memory.scoped_file.deleted:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'assistant_scoped_file',
      'delete',
      {
        payload: {
          ...event.scopedFile,
          assistantProjectId: null,
          conversationId: null
        },
        recordedAt
      }
    );
  });
};

export let recordAssistantConversationScopedFileDeleted = async (
  event: FabricEvents['assistant.conversation.scoped_file.deleted:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'assistant_scoped_file',
      'delete',
      {
        payload: {
          ...event.scopedFile,
          assistantProjectId: null,
          conversationId: event.conversation.id
        },
        recordedAt
      }
    );
  });
};

export let recordAssistantConversationDeleted = async (
  event: FabricEvents['assistant.conversation.deleted:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'assistant_conversation',
      'delete',
      {
        payload: {
          conversationId: event.conversation.id,
          assistantId: event.conversation.assistantId,
          assistantProjectId: event.conversation.assistantProjectId
        },
        recordedAt
      }
    );
  });
};

Fabric.listen('assistant.project.created:after', recordAssistantProjectCreated);
Fabric.listen('assistant.project.updated:after', recordAssistantProjectUpdated);
Fabric.listen('assistant.project.deleted:after', recordAssistantProjectDeleted);
Fabric.listen('assistant.project.file.created:after', recordAssistantProjectFileCreated);
Fabric.listen('assistant.project.file.deleted:after', recordAssistantProjectFileDeleted);
Fabric.listen('assistant.project.skill.attached:after', recordAssistantProjectSkillAttached);
Fabric.listen('assistant.project.skill.detached:after', recordAssistantProjectSkillDetached);
Fabric.listen(
  'assistant.project.scoped_file.deleted:after',
  recordAssistantProjectScopedFileDeleted
);
Fabric.listen(
  'assistant.memory.scoped_file.deleted:after',
  recordAssistantMemoryScopedFileDeleted
);
Fabric.listen(
  'assistant.conversation.scoped_file.deleted:after',
  recordAssistantConversationScopedFileDeleted
);
Fabric.listen('assistant.conversation.deleted:after', recordAssistantConversationDeleted);
