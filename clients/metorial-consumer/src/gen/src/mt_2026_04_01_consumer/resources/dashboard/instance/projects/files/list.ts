import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceProjectsFilesListOutput = {
  object: 'list';
  items: {
    object: 'assistant.project_file';
    id: string;
    kind: 'text' | 'image';
    name: string;
    mediaType: string;
    size: number;
    content?: { encoding: 'utf-8' | 'base64'; data: string } | undefined;
    createdAt: Date;
  }[];
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapDashboardInstanceProjectsFilesListOutput =
  /* @__PURE__ */ createMapper<DashboardInstanceProjectsFilesListOutput>(
    [7, [1, ['media_type', 'created_at']]],
    1
  );

export type DashboardInstanceProjectsFilesListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & {};

export let mapDashboardInstanceProjectsFilesListQuery =
  /* @__PURE__ */ createMapper<DashboardInstanceProjectsFilesListQuery>(0);
