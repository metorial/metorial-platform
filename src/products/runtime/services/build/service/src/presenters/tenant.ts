import type { Tenant } from '../../prisma/generated/client';

export let tenantPresenter = (tenant: Tenant) => ({
  object: 'forge#tenant',

  id: tenant.id,
  identifier: tenant.identifier,
  name: tenant.name,
  status: tenant.status,

  createdAt: tenant.createdAt,
  deletedAt: tenant.deletedAt
});
