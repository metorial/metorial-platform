import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceProjectsSkillsAttachOutput = {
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

export let mapDashboardInstanceProjectsSkillsAttachOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceProjectsSkillsAttachOutput>(
    ['created_at'],
    1
  );

export type DashboardInstanceProjectsSkillsAttachBody = { skillId: string };

export let mapDashboardInstanceProjectsSkillsAttachBody =
  /* @__PURE__ */ mapObject<DashboardInstanceProjectsSkillsAttachBody>([
    'skill_id'
  ]);
