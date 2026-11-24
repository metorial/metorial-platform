import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceProjectsWorkspaceListOutput = {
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

export let mapDashboardInstanceProjectsWorkspaceListOutput =
  /* @__PURE__ */ createMapper<DashboardInstanceProjectsWorkspaceListOutput>([
    7, 8
  ]);

export type DashboardInstanceProjectsWorkspaceListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & {};

export let mapDashboardInstanceProjectsWorkspaceListQuery =
  /* @__PURE__ */ createMapper<DashboardInstanceProjectsWorkspaceListQuery>(0);
