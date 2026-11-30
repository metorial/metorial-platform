import { createPurgePlan, type PurgeModelRule } from '@metorial/db-purge';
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
  rules: Record<string, PurgeModelRule>
) => {
  let { [rootModel]: _root, ...rest } = rules;
  return createPurgePlan({ graph, rootModel, scopeFields: [scopeField], rules: rest });
};

export let corePlans = {
  instance: plan(coreGraph, 'Instance', 'instanceOid', coreRules),
  project: plan(coreGraph, 'Project', 'projectOid', coreRules),
  organization: plan(coreGraph, 'Organization', 'organizationOid', coreRules)
};

export let integrationsPlans = {
  environment: plan(integrationsGraph, 'Environment', 'environmentOid', integrationsRules),
  instance: plan(integrationsGraph, 'Instance', 'instanceOid', integrationsRules),
  tenant: plan(integrationsGraph, 'Tenant', 'tenantOid', integrationsRules),
  project: plan(integrationsGraph, 'Project', 'projectOid', integrationsRules),
  organization: plan(integrationsGraph, 'Organization', 'organizationOid', integrationsRules)
};
