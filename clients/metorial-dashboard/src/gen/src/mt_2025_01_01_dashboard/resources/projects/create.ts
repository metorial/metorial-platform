import {
  createMapper,
  mapObject
} from '@metorial/util-resource-mapper/compact';

export type ProjectsCreateOutput = {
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

export let mapProjectsCreateOutput =
  /* @__PURE__ */ mapObject<ProjectsCreateOutput>(
    [
      ['counts', 0, [1, ['workspace_files', 'memory_files']]],
      'created_at',
      'updated_at'
    ],
    1
  );

export type ProjectsCreateBody = {
  name: string;
  description?: string | null | undefined;
  instructions?: string | null | undefined;
};

export let mapProjectsCreateBody =
  /* @__PURE__ */ createMapper<ProjectsCreateBody>(0);
