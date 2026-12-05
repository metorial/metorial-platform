import { db } from '@metorial/db';
import { runPurgeRoots, type PurgeRoot } from '@metorial/db-purge';
import { defineDeletionHandler } from '../definitions/handler';
import { corePlans } from '../lib/plans';
import { getDeletionScope } from '../lib/scope';

export let coreDbDeletionHandler = defineDeletionHandler({
  key: 'core.db',
  scopes: ['organization', 'project', 'instance'],
  stages: ['purge', 'finalize'],
  after: [
    'federation.billing',
    'platform.genesis',
    'platform.consumerAuth',
    'platform.aiGateway',
    'platform.agentTracking'
  ],
  run: async ({ deletion, cursor }) => {
    let scope = await getDeletionScope(deletion);

    let roots: PurgeRoot[] = [
      ...scope.instanceOids.map(oid => ({
        kind: 'plan' as const,
        client: db,
        plan: corePlans.instance,
        oid
      })),
      ...scope.projectOids.map(oid => ({
        kind: 'plan' as const,
        client: db,
        plan: corePlans.project,
        oid
      }))
    ];

    if (deletion.resourceType === 'organization') {
      roots.push({
        kind: 'plan',
        client: db,
        plan: corePlans.organization,
        oid: deletion.organizationOid
      });
    }

    return runPurgeRoots(roots, cursor);
  }
});
