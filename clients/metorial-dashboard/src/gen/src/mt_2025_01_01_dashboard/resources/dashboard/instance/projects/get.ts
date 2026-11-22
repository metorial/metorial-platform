import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceProjectsGetOutput = {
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

export let mapDashboardInstanceProjectsGetOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceProjectsGetOutput>(
    [
      ['counts', 0, [1, ['workspace_files', 'memory_files']]],
      'created_at',
      'updated_at'
    ],
    1
  );
