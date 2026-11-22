import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceProjectsSkillsDetachOutput = {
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

export let mapManagementInstanceProjectsSkillsDetachOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceProjectsSkillsDetachOutput>(
    ['created_at'],
    1
  );
