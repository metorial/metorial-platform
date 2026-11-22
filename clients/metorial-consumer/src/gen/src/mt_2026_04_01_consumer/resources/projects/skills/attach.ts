import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ProjectsSkillsAttachOutput = {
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

export let mapProjectsSkillsAttachOutput =
  /* @__PURE__ */ mapObject<ProjectsSkillsAttachOutput>(['created_at'], 1);

export type ProjectsSkillsAttachBody = { skillId: string };

export let mapProjectsSkillsAttachBody =
  /* @__PURE__ */ mapObject<ProjectsSkillsAttachBody>(['skill_id']);
