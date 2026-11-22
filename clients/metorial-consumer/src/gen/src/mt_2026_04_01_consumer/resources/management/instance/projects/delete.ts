import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceProjectsDeleteOutput = {
  object: 'assistant.project';
  id: string;
  status: 'active' | 'deleting';
  name: string;
  description: string | null;
  instructions: string | null;
  counts: {
    conversations: number;
    files: number;
    skills: number;
    workspaceFiles: number;
    memoryFiles: number;
  };
  createdAt: Date;
  updatedAt: Date;
};

export let mapManagementInstanceProjectsDeleteOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceProjectsDeleteOutput>(
    [
      ['counts', 0, [1, ['workspace_files', 'memory_files']]],
      'created_at',
      'updated_at'
    ],
    1
  );
