import { forbiddenError, notFoundError, ServiceError } from '@lowerdeck/error';
import type { Instance, Project } from '@metorial/db';
import { skillService } from '@metorial/module-skill';
import { storeService } from '@metorial/module-store';
import type { AssistantAccess } from './definitions/implementation';

export let storeAccessInput = (access: AssistantAccess) => ({
  authorization: access.authorization,
  defaultPermissions: access.defaultPermissions,
  overridePermissions: access.overridePermissions
});

export let loadReadableSkill = async (d: {
  project: Project;
  instance: Instance;
  access: AssistantAccess;
  skillId: string;
}) => {
  let skill = await skillService.getSkillById({
    project: d.project,
    instance: d.instance,
    skillId: d.skillId,
    accessTags: d.access.authorization.type == 'restricted' ? d.access.accessTags : undefined
  });
  if (!skill.store) throw new ServiceError(notFoundError('skill.store', d.skillId));

  let permissions = await storeService.getStorePermissions({
    project: d.project,
    instance: d.instance,
    store: skill.store,
    ...storeAccessInput(d.access)
  });

  let canRead = permissions.hasFullAccess || permissions.permissions.includes('content_read');
  if (!canRead) {
    throw new ServiceError(forbiddenError({ message: 'You cannot read this skill.' }));
  }

  return { skill, store: skill.store, permissions };
};
