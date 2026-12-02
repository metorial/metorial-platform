import { addAwaitedAfterTransactionHook } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { clearPublicPortalCachesWhere } from '../services/portal';

let clearAfterCommit = (where: Parameters<typeof clearPublicPortalCachesWhere>[0]) =>
  addAwaitedAfterTransactionHook(async () => {
    await clearPublicPortalCachesWhere(where).catch(error =>
      console.error('Portal cache invalidation failed', error)
    );
  });

for (let event of [
  'organization.deleted:after',
  'organization.restored:after',
  'organization.banned:after',
  'organization.unbanned:after',
  'organization.purged:after'
] as const) {
  Fabric.listen(event, async ({ organization }) =>
    clearAfterCommit({ organizationOid: organization.oid })
  );
}

for (let event of [
  'organization.project.deleted:after',
  'organization.project.restored:after',
  'organization.project.purged:after'
] as const) {
  Fabric.listen(event, async ({ project }) =>
    clearAfterCommit({ instance: { projectOid: project.oid } })
  );
}

for (let event of [
  'organization.project.instance.deleted:after',
  'organization.project.instance.restored:after',
  'organization.project.instance.purged:after'
] as const) {
  Fabric.listen(event, async ({ instance }) =>
    clearAfterCommit({ instanceOid: instance.oid })
  );
}
