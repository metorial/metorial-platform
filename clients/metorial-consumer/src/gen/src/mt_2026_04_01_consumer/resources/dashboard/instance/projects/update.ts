import {
  createMapper,
  mapObject
} from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceProjectsUpdateOutput = {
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

export let mapDashboardInstanceProjectsUpdateOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceProjectsUpdateOutput>(
    [
      ['counts', 0, [1, ['workspace_files', 'memory_files']]],
      'created_at',
      'updated_at'
    ],
    1
  );

export type DashboardInstanceProjectsUpdateBody = {
  name?: string | undefined;
  description?: string | null | undefined;
  instructions?: string | null | undefined;
};

export let mapDashboardInstanceProjectsUpdateBody =
  /* @__PURE__ */ createMapper<DashboardInstanceProjectsUpdateBody>(0);
