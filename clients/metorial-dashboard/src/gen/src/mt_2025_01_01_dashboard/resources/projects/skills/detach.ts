import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ProjectsSkillsDetachOutput = {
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

export let mapProjectsSkillsDetachOutput =
  /* @__PURE__ */ mapObject<ProjectsSkillsDetachOutput>(['created_at'], 1);
