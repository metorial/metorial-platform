import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceProjectsSkillsDetachOutput = {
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
};

export let mapDashboardInstanceProjectsSkillsDetachOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceProjectsSkillsDetachOutput>(
    ['created_at'],
    1
  );
