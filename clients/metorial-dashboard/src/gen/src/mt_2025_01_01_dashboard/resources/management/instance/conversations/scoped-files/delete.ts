import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceConversationsScopedFilesDeleteOutput = {
  object: 'assistant.scoped_file';
  id: string;
  area:
    | 'personal_memories'
    | 'conversation_workspace'
    | 'project_workspace'
    | 'project_memories';
  path: string;
  size: number;
  version: number;
  content?: { encoding: 'utf-8' | 'base64'; data: string } | undefined;
  createdAt: Date;
  updatedAt: Date;
};

export let mapManagementInstanceConversationsScopedFilesDeleteOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceConversationsScopedFilesDeleteOutput>(
    8
  );
