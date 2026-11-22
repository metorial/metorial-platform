import {
  createMapper,
  mapObject
} from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceProjectsCreateOutput = {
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

export let mapManagementInstanceProjectsCreateOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceProjectsCreateOutput>(
    [
      ['counts', 0, [1, ['workspace_files', 'memory_files']]],
      'created_at',
      'updated_at'
    ],
    1
  );

export type ManagementInstanceProjectsCreateBody = {
  name: string;
  description?: string | null | undefined;
  instructions?: string | null | undefined;
};

export let mapManagementInstanceProjectsCreateBody =
  /* @__PURE__ */ createMapper<ManagementInstanceProjectsCreateBody>(0);
