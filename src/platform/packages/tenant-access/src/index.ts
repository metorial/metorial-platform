import { notFoundError, ServiceError } from '@lowerdeck/error';
import type { InstanceStatus, OrganizationStatus, Prisma, ProjectStatus } from '@metorial/db';

type TenantRecord<Status> = { id: string; status: Status };

export let accessibleOrganizationWhere = {
  status: 'active'
} satisfies Prisma.OrganizationWhereInput;

export let accessibleProjectWhere = {
  status: 'active',
  organization: accessibleOrganizationWhere
} satisfies Prisma.ProjectWhereInput;

export let accessibleInstanceWhere = {
  status: 'active',
  project: { status: 'active' },
  organization: accessibleOrganizationWhere
} satisfies Prisma.InstanceWhereInput;

export let isTenantAccessible = (d: {
  organization?: Pick<TenantRecord<OrganizationStatus>, 'status'> | null;
  project?: Pick<TenantRecord<ProjectStatus>, 'status'> | null;
  instance?: Pick<TenantRecord<InstanceStatus>, 'status'> | null;
}) =>
  (!d.organization || d.organization.status === 'active') &&
  (!d.project || d.project.status === 'active') &&
  (!d.instance || d.instance.status === 'active');

// Inaccessible tenants must look like they don't exist, so the error names the most specific
// level the caller asked for, not the level that is actually disabled.
export let assertTenantAccessible = (d: {
  organization?: TenantRecord<OrganizationStatus> | null;
  project?: TenantRecord<ProjectStatus> | null;
  instance?: TenantRecord<InstanceStatus> | null;
}) => {
  if (isTenantAccessible(d)) return;

  if (d.instance) throw new ServiceError(notFoundError('instance', d.instance.id));
  if (d.project) throw new ServiceError(notFoundError('project', d.project.id));
  throw new ServiceError(notFoundError('organization', d.organization?.id));
};
