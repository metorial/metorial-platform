import {
  createMapper,
  mapObject
} from '@metorial/util-resource-mapper/compact';

export type ProjectsUpdateOutput = {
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

export let mapProjectsUpdateOutput =
  /* @__PURE__ */ mapObject<ProjectsUpdateOutput>(
    [
      ['counts', 0, [1, ['workspace_files', 'memory_files']]],
      'created_at',
      'updated_at'
    ],
    1
  );

export type ProjectsUpdateBody = {
  name?: string | undefined;
  description?: string | null | undefined;
  instructions?: string | null | undefined;
};

export let mapProjectsUpdateBody =
  /* @__PURE__ */ createMapper<ProjectsUpdateBody>(0);
