import { subspaceAuditResources } from '@metorial/audit-resources-subspace';
import { combineResourceSets, ResourceSetNames } from '../_lib/resource';
import { assistantResources } from './assistant';
import { coreResources } from './core';
import { machineAccessResources } from './machine-access';
import { observabilityResources } from './observability';
import { organizationResources } from './organization';
import { outpostResources } from './outpost';
import { sandboxResources } from './sandbox';
import { skillResources } from './skills';
import { slackResources } from './slack';
import { storageResources } from './storage';
import { workforceResources } from './workforce';

export let auditResources = combineResourceSets({
  ...assistantResources,
  ...coreResources,
  ...organizationResources,
  ...machineAccessResources,
  ...observabilityResources,
  ...outpostResources,
  ...sandboxResources,
  ...skillResources,
  ...slackResources,
  ...storageResources,
  ...workforceResources,
  ...subspaceAuditResources
});

export type AuditResource = typeof auditResources;

export type AuditResourceNames = ResourceSetNames<AuditResource>;

export * from '@metorial/audit-resources-subspace';
