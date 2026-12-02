import type { Tenant } from '@mtsrc/mcp-runtime-db';

export let tenantPresenter = (tenant: Tenant) => ({
  object: 'shuttle#tenant',

  id: tenant.id,
  identifier: tenant.identifier,
  name: tenant.name,
  status: tenant.status,

  createdAt: tenant.createdAt
});
