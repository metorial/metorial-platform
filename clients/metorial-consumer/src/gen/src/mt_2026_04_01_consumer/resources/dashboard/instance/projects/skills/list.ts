import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceProjectsSkillsListOutput = {
  object: 'list';
  items: {
    object: 'assistant.project_skill';
    id: string;
    skill: {
      id: string;
      name: string;
      slug: string | null;
      description: string | null;
    };
    available: boolean;
    createdAt: Date;
  }[];
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapDashboardInstanceProjectsSkillsListOutput =
  /* @__PURE__ */ createMapper<DashboardInstanceProjectsSkillsListOutput>(
    [7, [1, ['created_at']]],
    1
  );

export type DashboardInstanceProjectsSkillsListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & {};

export let mapDashboardInstanceProjectsSkillsListQuery =
  /* @__PURE__ */ createMapper<DashboardInstanceProjectsSkillsListQuery>(0);
