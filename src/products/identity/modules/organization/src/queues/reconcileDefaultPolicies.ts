import { createBackfill } from '@lowerdeck/backfill';
import { createOrganizationActorAuditScope } from '@metorial/audit-scope';
import { getConfig } from '@metorial/config';
import { db, type Prisma } from '@metorial/db';
import {
  defaultAdminScopesHash,
  defaultEveryoneScopesHash
} from '../definitions/defaultScopes';
import { accessPolicyService } from '../services/accessPolicy';
import { authBootstrapService } from '../services/authBootstrap';
import { organizationActorService } from '../services/organizationActor';

let outdatedWhere: Prisma.AccessPolicyWhereInput = {
  hasBeenCustomized: false,
  OR: [
    { type: 'admin', autoUpdateScopesHash: { not: defaultAdminScopesHash } },
    { type: 'everyone', autoUpdateScopesHash: { not: defaultEveryoneScopesHash } },

    { type: 'admin', autoUpdateScopesHash: null },
    { type: 'everyone', autoUpdateScopesHash: null }
  ]
};

// The key carries the current default hashes, so changing the default scopes starts a new run.
export let reconcileDefaultPoliciesBackfill = createBackfill({
  db,
  key: `org/def-policy/${defaultAdminScopesHash.slice(0, 10)}-${defaultEveryoneScopesHash.slice(0, 10)}`,
  redisUrl: getConfig().redisUrl,

  scan: async ({ cursor, take }) => ({
    items: await db.accessPolicy.findMany({
      where: { ...outdatedWhere, id: cursor ? { gt: cursor } : undefined },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    })
  }),

  remaining: () => db.accessPolicy.count({ where: outdatedWhere }),

  item: { concurrency: 5, limiter: { max: 5, duration: 1000 } },

  process: async item => {
    let accessPolicy = await db.accessPolicy.findUnique({
      where: { id: item.id },
      include: { organization: true }
    });
    if (!accessPolicy) return 'skipped';

    let system = await organizationActorService.getSystemActor({
      organization: accessPolicy.organization
    });
    let auditScope = createOrganizationActorAuditScope({
      organization: accessPolicy.organization,
      organizationActor: system,
      context: { ip: '0.0.0.0', ua: 'Metorial System' }
    });

    if (
      accessPolicy.type == 'admin' &&
      accessPolicy.autoUpdateScopesHash != defaultAdminScopesHash &&
      !accessPolicy.hasBeenCustomized
    ) {
      await accessPolicyService.updateAccessPolicy({
        accessPolicy,
        organization: accessPolicy.organization,
        auditScope,
        allowDefaultDocumentUpdate: true,
        input: {
          document: await authBootstrapService.getAdminPolicyDocument({
            organization: accessPolicy.organization
          }),
          message: 'Update default administrators policy'
        }
      });

      await db.accessPolicy.updateMany({
        where: { id: accessPolicy.id },
        data: { autoUpdateScopesHash: defaultAdminScopesHash }
      });
    }

    if (
      accessPolicy.type == 'everyone' &&
      accessPolicy.autoUpdateScopesHash != defaultEveryoneScopesHash &&
      !accessPolicy.hasBeenCustomized
    ) {
      await accessPolicyService.updateAccessPolicy({
        accessPolicy,
        organization: accessPolicy.organization,
        auditScope,
        allowDefaultDocumentUpdate: true,
        input: {
          document: await authBootstrapService.getEveryonePolicyDocument({
            organization: accessPolicy.organization
          }),
          message: 'Reconcile default everyone policy'
        }
      });

      await db.accessPolicy.updateMany({
        where: { id: accessPolicy.id },
        data: { autoUpdateScopesHash: defaultEveryoneScopesHash }
      });
    }
  }
});

export let reconcileDefaultPoliciesProcessors = reconcileDefaultPoliciesBackfill.processor;
