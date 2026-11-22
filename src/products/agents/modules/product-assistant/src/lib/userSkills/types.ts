export type UserSkillSource = 'project' | 'conversation';

export type ResolvedSkill = {
  id: string;
  name: string;
  slug: string | null;
  description: string | null;
  storeId: string;
  source?: UserSkillSource;
};

export type UnavailableSkillReason = 'no_access' | 'deleted';

export type UnavailableSkill = {
  skillId: string;
  name?: string;
  reason: UnavailableSkillReason;
  source?: UserSkillSource;
};

export type UserSkillEntry = {
  slug: string;
  name: string;
  description: string | null;
  path: string;
  source?: UserSkillSource;
};
