import { v } from '@lowerdeck/validation';
import { resource } from '../../_lib/resource';

export let assistantProjectAuditResource = resource({
  name: 'assistant_project',
  payload: v.typedAny<{
    id: string;
    name: string;
    description: string | null;
    instructionsLength: number;
    counts?: {
      conversations: number;
      files: number;
      skills: number;
      workspaceFiles: number;
      memoryFiles: number;
    };
  }>('assistant_project'),
  presenter: undefined,
  actions: {
    create: true,
    update: true,
    delete: true
  }
});

export let assistantProjectFileAuditResource = resource({
  name: 'assistant_project_file',
  payload: v.typedAny<{
    assistantProjectId: string;
    id: string;
    fileId: string;
    name: string;
    kind: 'text' | 'image';
    mediaType: string;
    byteSize: number;
  }>('assistant_project_file'),
  presenter: undefined,
  actions: {
    create: true,
    delete: true
  }
});

export let assistantProjectSkillAuditResource = resource({
  name: 'assistant_project_skill',
  payload: v.typedAny<{
    assistantProjectId: string;
    skillId: string;
    skillName: string;
  }>('assistant_project_skill'),
  presenter: undefined,
  actions: {
    create: true,
    delete: true
  }
});

export let assistantScopedFileAuditResource = resource({
  name: 'assistant_scoped_file',
  payload: v.typedAny<{
    id: string;
    area:
      | 'personal_memories'
      | 'conversation_workspace'
      | 'project_workspace'
      | 'project_memories';
    path: string;
    byteSize: number;
    version: number;
    assistantProjectId: string | null;
    conversationId: string | null;
  }>('assistant_scoped_file'),
  presenter: undefined,
  actions: {
    delete: true
  }
});

export let assistantConversationAuditResource = resource({
  name: 'assistant_conversation',
  payload: v.typedAny<{
    conversationId: string;
    assistantId: string;
    assistantProjectId: string | null;
  }>('assistant_conversation'),
  presenter: undefined,
  actions: {
    delete: true
  }
});
