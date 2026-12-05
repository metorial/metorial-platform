import { addAfterTransactionHook, type Organization } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { isAgentTrackingEnabled } from '../lib/client';
import { shouldSyncOrganization } from '../lib/flag';
import { reconcileSingleQueue } from '../queues/reconcile';
import { syncScopeQueue, type ScopeSyncTarget } from '../queues/syncScope';

let enqueueScopeSync = async (organization: Organization, target: ScopeSyncTarget) => {
  if (!isAgentTrackingEnabled()) return;

  await addAfterTransactionHook(async () => {
    if (!(await shouldSyncOrganization(async () => organization))) return;

    await syncScopeQueue.add(target);
  });
};

let enqueueOrganizationReconcile = async (organization: Organization) => {
  if (!isAgentTrackingEnabled()) return;

  await addAfterTransactionHook(async () => {
    if (!(await shouldSyncOrganization(async () => organization))) return;

    await reconcileSingleQueue.add({ organizationId: organization.id });
  });
};

Fabric.listen('organization.updated:after', async ({ organization }) =>
  enqueueScopeSync(organization, { type: 'organization', id: organization.id })
);

Fabric.listen('organization.deleted:after', async ({ organization }) =>
  enqueueScopeSync(organization, { type: 'organization', id: organization.id })
);

Fabric.listen('organization.project.updated:after', async ({ organization, project }) =>
  enqueueScopeSync(organization, { type: 'project', id: project.id })
);

Fabric.listen('organization.project.deleted:after', async ({ organization, project }) =>
  enqueueScopeSync(organization, { type: 'project', id: project.id })
);

Fabric.listen(
  'organization.project.instance.updated:after',
  async ({ organization, instance }) =>
    enqueueScopeSync(organization, { type: 'instance', id: instance.id })
);

Fabric.listen(
  'organization.project.instance.deleted:after',
  async ({ organization, instance }) =>
    enqueueScopeSync(organization, { type: 'instance', id: instance.id })
);

Fabric.listen('organization.banned:after', async ({ organization }) =>
  enqueueScopeSync(organization, { type: 'organization', id: organization.id })
);

Fabric.listen('organization.purged:after', async ({ organization }) =>
  enqueueScopeSync(organization, { type: 'organization', id: organization.id })
);

Fabric.listen('organization.unbanned:after', async ({ organization }) => {
  await enqueueScopeSync(organization, {
    type: 'organization',
    id: organization.id,
    revive: true
  });
  await enqueueOrganizationReconcile(organization);
});

Fabric.listen('organization.restored:after', async ({ organization }) => {
  await enqueueScopeSync(organization, {
    type: 'organization',
    id: organization.id,
    revive: true
  });
  await enqueueOrganizationReconcile(organization);
});

Fabric.listen('organization.project.restored:after', async ({ organization, project }) =>
  enqueueScopeSync(organization, { type: 'project', id: project.id, revive: true })
);

Fabric.listen('organization.project.purged:after', async ({ organization, project }) =>
  enqueueScopeSync(organization, { type: 'project', id: project.id })
);

Fabric.listen(
  'organization.project.instance.restored:after',
  async ({ organization, instance }) =>
    enqueueScopeSync(organization, { type: 'instance', id: instance.id, revive: true })
);

Fabric.listen(
  'organization.project.instance.purged:after',
  async ({ organization, instance }) =>
    enqueueScopeSync(organization, { type: 'instance', id: instance.id })
);
