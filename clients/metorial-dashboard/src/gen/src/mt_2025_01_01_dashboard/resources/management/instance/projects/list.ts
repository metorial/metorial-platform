import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceProjectsListOutput = {
  object: 'list';
  items: {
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
  }[];
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapManagementInstanceProjectsListOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceProjectsListOutput>(
    [
      7,
      [
        1,
        [
          ['counts', 0, [1, ['workspace_files', 'memory_files']]],
          'created_at',
          'updated_at'
        ]
      ]
    ],
    1
  );

export type ManagementInstanceProjectsListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & {};

export let mapManagementInstanceProjectsListQuery =
  /* @__PURE__ */ createMapper<ManagementInstanceProjectsListQuery>(0);
