import { ServiceError } from '@lowerdeck/error';
import type { Instance, ProductAssistantConversation, Project } from '@metorial/db';
import { db } from '@metorial/db';
import type { AssistantAccess } from '../definitions/implementation';
import { loadReadableSkill } from '../skillAccess';
import type { ResolvedSkill, UnavailableSkill } from '../userSkills/types';
import type { ProjectContext } from './types';

export let loadProjectContext = async (d: {
  conversation: Pick<
    ProductAssistantConversation,
    'assistantProjectOid' | 'projectOid' | 'instanceOid' | 'createdByResourceActorOid'
  >;
}): Promise<ProjectContext | null> => {
  if (d.conversation.assistantProjectOid == null) return null;

  let project = await db.productAssistantProject.findFirst({
    where: {
      oid: d.conversation.assistantProjectOid,
      status: 'active',
      projectOid: d.conversation.projectOid,
      instanceOid: d.conversation.instanceOid,
      createdByResourceActorOid: d.conversation.createdByResourceActorOid
    },
    include: {
      files: { include: { file: true }, orderBy: { oid: 'asc' } },
      skills: { include: { skill: true }, orderBy: { oid: 'asc' } }
    }
  });
  if (!project) return null;

  let { files, skills, ...row } = project;

  return { project: row, files, skills };
};

export let resolveProjectSkills = async (d: {
  project: Project;
  instance: Instance;
  access: AssistantAccess;
  context: Pick<ProjectContext, 'skills'>;
}): Promise<{ available: ResolvedSkill[]; unavailable: UnavailableSkill[] }> => {
  let results = await Promise.all(
    d.context.skills.map(async ({ skill }): Promise<ResolvedSkill | UnavailableSkill> => {
      if (skill.status != 'active') {
        return { skillId: skill.id, name: skill.name, reason: 'deleted', source: 'project' };
      }

      try {
        let readable = await loadReadableSkill({
          project: d.project,
          instance: d.instance,
          access: d.access,
          skillId: skill.id
        });

        return {
          id: readable.skill.id,
          name: readable.skill.name,
          slug: readable.skill.slug,
          description: readable.skill.description,
          storeId: readable.store.id,
          source: 'project'
        };
      } catch (error) {
        if (!(error instanceof ServiceError)) throw error;

        return { skillId: skill.id, reason: 'no_access', source: 'project' };
      }
    })
  );

  let available: ResolvedSkill[] = [];
  let unavailable: UnavailableSkill[] = [];

  for (let result of results) {
    if ('skillId' in result) unavailable.push(result);
    else available.push(result);
  }

  return { available, unavailable };
};
