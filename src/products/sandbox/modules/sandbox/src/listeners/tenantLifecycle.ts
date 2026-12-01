import { Fabric } from '@metorial/fabric';
import { hibernateInstanceMachines } from '../queues/instanceHibernate';
import { suspendSandboxTenants } from '../queues/tenantSuspend';

for (let event of ['deleted', 'banned'] as const) {
  Fabric.listen(`organization.${event}:after`, async ({ organization }) => {
    await suspendSandboxTenants({ organizationId: organization.id }, true);
  });
}

for (let event of ['restored', 'unbanned'] as const) {
  Fabric.listen(`organization.${event}:after`, async ({ organization }) => {
    if (organization.status !== 'active') return;
    await suspendSandboxTenants({ organizationId: organization.id }, false);
  });
}

Fabric.listen('organization.project.deleted:after', async ({ project }) => {
  await suspendSandboxTenants({ projectId: project.id }, true);
});

Fabric.listen('organization.project.restored:after', async ({ project }) => {
  await suspendSandboxTenants({ projectId: project.id }, false);
});

Fabric.listen('organization.project.instance.deleted:after', async ({ instance }) => {
  await hibernateInstanceMachines({ instanceId: instance.id });
});
