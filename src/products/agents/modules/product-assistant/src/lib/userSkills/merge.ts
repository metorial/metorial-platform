import type { ResolvedSkill, UnavailableSkill } from './types';

type SkillResolution = { available: ResolvedSkill[]; unavailable: UnavailableSkill[] };

export let mergeUserSkills = (d: {
  project?: SkillResolution;
  conversation: SkillResolution;
}): SkillResolution => {
  let availableIds = new Set<string>();
  let unavailableIds = new Set<string>();

  let available: ResolvedSkill[] = [];
  for (let skill of [
    ...(d.project?.available ?? []).map(item => ({ ...item, source: 'project' as const })),
    ...d.conversation.available.map(item => ({ ...item, source: 'conversation' as const }))
  ]) {
    if (availableIds.has(skill.id)) continue;

    availableIds.add(skill.id);
    available.push(skill);
  }

  let unavailable: UnavailableSkill[] = [];
  for (let skill of [
    ...(d.project?.unavailable ?? []).map(item => ({ ...item, source: 'project' as const })),
    ...d.conversation.unavailable.map(item => ({
      ...item,
      source: 'conversation' as const
    }))
  ]) {
    if (availableIds.has(skill.skillId) || unavailableIds.has(skill.skillId)) continue;

    unavailableIds.add(skill.skillId);
    unavailable.push(skill);
  }

  return { available, unavailable };
};
