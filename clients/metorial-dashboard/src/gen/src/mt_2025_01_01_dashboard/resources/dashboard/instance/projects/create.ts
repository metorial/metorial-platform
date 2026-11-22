import {
  createMapper,
  mapObject
} from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceProjectsCreateOutput = {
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

export let mapDashboardInstanceProjectsCreateOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceProjectsCreateOutput>(
    [
      ['counts', 0, [1, ['workspace_files', 'memory_files']]],
      'created_at',
      'updated_at'
    ],
    1
  );

export type DashboardInstanceProjectsCreateBody = {
  name: string;
  description?: string | null | undefined;
  instructions?: string | null | undefined;
};

export let mapDashboardInstanceProjectsCreateBody =
  /* @__PURE__ */ createMapper<DashboardInstanceProjectsCreateBody>(0);
