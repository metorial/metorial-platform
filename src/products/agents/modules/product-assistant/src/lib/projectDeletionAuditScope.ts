import { createSystemAuditScope } from '@metorial/audit-scope';
import type { ProductAssistantProject } from '@metorial/db';
import { db } from '@metorial/db';

export let projectDeleteJobName = 'pa/project/delete';

export let createProjectDeletionAuditScope = async (d: {
  assistantProject: Pick<ProductAssistantProject, 'instanceOid'>;
}) => {
  let instance = await db.instance.findUniqueOrThrow({
    where: { oid: d.assistantProject.instanceOid },
    include: { organization: true }
  });

  return createSystemAuditScope({
    organization: instance.organization,
    instance,
    job: projectDeleteJobName
  });
};
