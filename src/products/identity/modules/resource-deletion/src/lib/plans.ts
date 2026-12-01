import { createPurgePlan, type PurgeModelRule, type PurgeWhere } from '@metorial/db-purge';
import { coreObjectRules, integrationsObjectRules } from './objectCleanup';
import { purgeGraph as coreGraph } from '../generated/corePurgeGraph';
import { purgeGraph as integrationsGraph } from '../generated/integrationsPurgeGraph';

let retain = (
  models: string[],
  hooks: Record<string, PurgeModelRule>
): Record<string, PurgeModelRule> => ({
  ...hooks,
  ...Object.fromEntries(models.map(model => [model, { retain: true }]))
});

// Root rows stay as tombstones so ids referenced from audit logs, invoices and the deletion
// ledger keep resolving.
export let coreRules = retain(
  ['Organization', 'Project', 'Instance', 'ResourceDeletion', 'ResourceDeletionStep'],
  coreObjectRules
);

// Environments and tenants are deleted at the very end (see integrationsDb handler), so the root
// list stays stable while the purge pages through it.
export let integrationsRules = retain(
  ['Organization', 'Project', 'Instance', 'Environment', 'Tenant'],
  integrationsObjectRules
);

let plan = (
  graph: typeof coreGraph,
  rootModel: string,
  scopeField: string,
  rules: Record<string, PurgeModelRule>,
  ownership: Record<string, PurgeWhere>
) => {
  let { [rootModel]: _root, ...rest } = rules;
  return createPurgePlan({
    graph,
    rootModel,
    scopeFields: [scopeField],
    rules: rest,
    ownership
  });
};

// For every tenancy model: its rows that contain the root, or that the root contains. A purged
// row must not reference a tenancy row outside this set; if it does, it belongs to another
// customer and is left alone (and a database cascade into it aborts the purge).
export let coreOwnership = {
  instance: {
    Instance: oid => ({ oid }),
    Project: oid => ({ instances: { some: { oid } } }),
    Organization: oid => ({ instances: { some: { oid } } })
  },
  project: {
    Project: oid => ({ oid }),
    Instance: oid => ({ projectOid: oid }),
    Organization: oid => ({ projects: { some: { oid } } })
  },
  organization: {
    Organization: oid => ({ oid }),
    Project: oid => ({ organizationOid: oid }),
    Instance: oid => ({ organizationOid: oid })
  }
} satisfies Record<string, Record<string, PurgeWhere>>;

export let integrationsOwnership = {
  environment: {
    Environment: oid => ({ oid }),
    Instance: oid => ({ environmentOid: oid }),
    Tenant: oid => ({ environments: { some: { oid } } }),
    Project: oid => ({ tenant: { is: { environments: { some: { oid } } } } }),
    Organization: oid => ({
      projects: { some: { tenant: { is: { environments: { some: { oid } } } } } }
    })
  },
  instance: {
    Instance: oid => ({ oid }),
    Environment: oid => ({ instances: { some: { oid } } }),
    Project: oid => ({ instances: { some: { oid } } }),
    Tenant: oid => ({ projects: { some: { instances: { some: { oid } } } } }),
    Organization: oid => ({ instances: { some: { oid } } })
  },
  tenant: {
    Tenant: oid => ({ oid }),
    Project: oid => ({ tenantOid: oid }),
    Environment: oid => ({ tenantOid: oid }),
    Instance: oid => ({ project: { is: { tenantOid: oid } } }),
    Organization: oid => ({ projects: { some: { tenantOid: oid } } })
  },
  project: {
    Project: oid => ({ oid }),
    Tenant: oid => ({ projects: { some: { oid } } }),
    Environment: oid => ({ tenant: { is: { projects: { some: { oid } } } } }),
    Instance: oid => ({ projectOid: oid }),
    Organization: oid => ({ projects: { some: { oid } } })
  },
  organization: {
    Organization: oid => ({ oid }),
    Project: oid => ({ organizationOid: oid }),
    Instance: oid => ({ organizationOid: oid }),
    Tenant: oid => ({ projects: { some: { organizationOid: oid } } }),
    Environment: oid => ({ tenant: { is: { projects: { some: { organizationOid: oid } } } } })
  }
} satisfies Record<string, Record<string, PurgeWhere>>;

export let corePlans = {
  instance: plan(coreGraph, 'Instance', 'instanceOid', coreRules, coreOwnership.instance),
  project: plan(coreGraph, 'Project', 'projectOid', coreRules, coreOwnership.project),
  organization: plan(
    coreGraph,
    'Organization',
    'organizationOid',
    coreRules,
    coreOwnership.organization
  )
};

let integrationsPlan = (
  rootModel: string,
  scopeField: string,
  ownership: Record<string, PurgeWhere>
) => plan(integrationsGraph, rootModel, scopeField, integrationsRules, ownership);

export let integrationsPlans = {
  environment: integrationsPlan(
    'Environment',
    'environmentOid',
    integrationsOwnership.environment
  ),
  instance: integrationsPlan('Instance', 'instanceOid', integrationsOwnership.instance),
  tenant: integrationsPlan('Tenant', 'tenantOid', integrationsOwnership.tenant),
  project: integrationsPlan('Project', 'projectOid', integrationsOwnership.project),
  organization: integrationsPlan(
    'Organization',
    'organizationOid',
    integrationsOwnership.organization
  )
};
