import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceMemoriesListOutput = {
  object: 'list';
  items: {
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
  }[];
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapDashboardInstanceMemoriesListOutput =
  /* @__PURE__ */ createMapper<DashboardInstanceMemoriesListOutput>([7, 8]);

export type DashboardInstanceMemoriesListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & {};

export let mapDashboardInstanceMemoriesListQuery =
  /* @__PURE__ */ createMapper<DashboardInstanceMemoriesListQuery>(0);
