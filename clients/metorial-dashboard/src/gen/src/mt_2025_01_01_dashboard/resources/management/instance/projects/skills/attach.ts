import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceProjectsSkillsAttachOutput = {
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

export let mapManagementInstanceProjectsSkillsAttachOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceProjectsSkillsAttachOutput>(
    ['created_at'],
    1
  );

export type ManagementInstanceProjectsSkillsAttachBody = { skillId: string };

export let mapManagementInstanceProjectsSkillsAttachBody =
  /* @__PURE__ */ mapObject<ManagementInstanceProjectsSkillsAttachBody>([
    'skill_id'
  ]);
