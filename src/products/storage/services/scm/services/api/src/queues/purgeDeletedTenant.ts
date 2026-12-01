import { hourlyPacedDelay } from '@lowerdeck/queue';
import {
  createPhasedJob,
  type PhasedJobPhase,
  RETENTION_BATCH_SIZE,
  retentionPhaseBatch
} from '@lowerdeck/retention-runner';
import type { Tenant } from '../../prisma/generated/client';
import { db } from '../db';
import { env } from '../env';
import { codeBucketClient } from '../lib/codeWorkspace';
import { discardBackendSecrets, discardNebulaSecrets } from '../lib/scmCredentials';
import { isRetryableScmProviderError } from '../lib/scmProviderError';
import { deleteProviderRepositoryWebhook } from '../lib/scmRepositoryWebhook';

let EXTERNAL_BATCH_SIZE = 50;

let selectOids = { oid: true } as const;

let oidsOf = (records: { oid: bigint }[]) => records.map(record => record.oid);

let deleteRowsWhere = <Where>(d: {
  findMany: (args: {
    where: Where;
    select: typeof selectOids;
    take: number;
  }) => Promise<{ oid: bigint }[]>;
  deleteMany: (args: { where: { oid: { in: bigint[] } } }) => Promise<unknown>;
  where: Where;
}) =>
  retentionPhaseBatch({
    findMany: () =>
      d.findMany({ where: d.where, select: selectOids, take: RETENTION_BATCH_SIZE }),
    deleteMany: records => d.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

// A webhook the provider no longer lets us remove (app uninstalled, repo gone, revoked token)
// can't be cleaned up from here; only transient failures are worth retrying.
let deregisterTenantRepoWebhooks = (tenant: Tenant) =>
  retentionPhaseBatch({
    batchSize: EXTERNAL_BATCH_SIZE,
    findMany: () =>
      db.scmRepositoryWebhook.findMany({
        where: { repo: { tenantOid: tenant.oid } },
        include: { repo: { include: { installation: { include: { backend: true } } } } },
        take: EXTERNAL_BATCH_SIZE
      }),
    beforeDelete: async webhooks => {
      for (let webhook of webhooks) {
        try {
          await deleteProviderRepositoryWebhook(webhook.repo, webhook.externalId);
        } catch (error) {
          if (isRetryableScmProviderError(error)) throw error;
          console.warn('Could not deregister repository webhook', webhook.id, error);
        }
      }

      await discardNebulaSecrets({
        tenantOid: tenant.oid,
        nebulaSecretIds: webhooks.map(webhook => webhook.signingSecretNebulaSecretId)
      });
    },
    deleteMany: webhooks =>
      db.scmRepositoryWebhook.deleteMany({ where: { oid: { in: oidsOf(webhooks) } } })
  });

let deleteTenantCodeBucketContents = async (tenant: Tenant, cursor?: string) => {
  let codeBuckets = await db.codeBucket.findMany({
    where: {
      tenantOid: tenant.oid,
      deletedAt: null,
      id: cursor ? { gt: cursor } : undefined
    },
    select: { id: true },
    orderBy: { id: 'asc' },
    take: EXTERNAL_BATCH_SIZE
  });

  for (let codeBucket of codeBuckets) {
    await codeBucketClient.deleteBucketPath({ bucketId: codeBucket.id, path: '/' });
  }

  return {
    hasMore: codeBuckets.length === EXTERNAL_BATCH_SIZE,
    cursor: codeBuckets[codeBuckets.length - 1]?.id
  };
};

let deleteTenantChangeNotifications = (tenant: Tenant) =>
  deleteRowsWhere({
    findMany: args => db.changeNotification.findMany(args),
    deleteMany: args => db.changeNotification.deleteMany(args),
    where: { tenantOid: tenant.oid }
  });

let deleteTenantRepositorySyncs = (tenant: Tenant) =>
  deleteRowsWhere({
    findMany: args => db.scmRepositorySync.findMany(args),
    deleteMany: args => db.scmRepositorySync.deleteMany(args),
    where: { tenantOid: tenant.oid }
  });

let deleteTenantRepositoryPushes = (tenant: Tenant) =>
  deleteRowsWhere({
    findMany: args => db.scmRepositoryPush.findMany(args),
    deleteMany: args => db.scmRepositoryPush.deleteMany(args),
    where: { tenantOid: tenant.oid }
  });

let deleteTenantCodeBuckets = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.codeBucket.findMany({
        where: { tenantOid: tenant.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: async codeBuckets => {
      let oids = oidsOf(codeBuckets);

      await db.codeBucketTemplate.updateMany({
        where: { providerBucketOid: { in: oids } },
        data: { providerBucketOid: null }
      });
      await db.codeBucket.updateMany({
        where: { parentOid: { in: oids } },
        data: { parentOid: null }
      });
      await db.codeBucket.deleteMany({ where: { oid: { in: oids } } });
    }
  });

let deleteTenantRepositories = (tenant: Tenant) =>
  deleteRowsWhere({
    findMany: args => db.scmRepository.findMany(args),
    deleteMany: args => db.scmRepository.deleteMany(args),
    where: { tenantOid: tenant.oid }
  });

let deleteTenantAccounts = (tenant: Tenant) =>
  deleteRowsWhere({
    findMany: args => db.scmAccount.findMany(args),
    deleteMany: args => db.scmAccount.deleteMany(args),
    where: { tenantOid: tenant.oid }
  });

let deleteTenantBackendSetupSessions = (tenant: Tenant) =>
  deleteRowsWhere({
    findMany: args => db.scmBackendSetupSession.findMany(args),
    deleteMany: args => db.scmBackendSetupSession.deleteMany(args),
    where: { tenantOid: tenant.oid }
  });

let deleteTenantInstallationSessions = (tenant: Tenant) =>
  deleteRowsWhere({
    findMany: args => db.scmInstallationSession.findMany(args),
    deleteMany: args => db.scmInstallationSession.deleteMany(args),
    where: { tenantOid: tenant.oid }
  });

// Installations are only unlinked: a GitHub App installation can back several tenants, so it
// is never uninstalled at the provider.
let deleteTenantInstallations = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.scmInstallation.findMany({
        where: { tenantOid: tenant.oid },
        select: { oid: true, tokensNebulaSecretId: true },
        take: RETENTION_BATCH_SIZE
      }),
    beforeDelete: installations =>
      discardNebulaSecrets({
        tenantOid: tenant.oid,
        nebulaSecretIds: installations.map(installation => installation.tokensNebulaSecretId)
      }),
    deleteMany: installations =>
      db.scmInstallation.deleteMany({ where: { oid: { in: oidsOf(installations) } } })
  });

let deleteTenantBackends = (tenant: Tenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.scmBackend.findMany({
        where: { tenantOid: tenant.oid },
        take: RETENTION_BATCH_SIZE
      }),
    beforeDelete: async backends => {
      for (let backend of backends) await discardBackendSecrets(backend);
    },
    deleteMany: backends =>
      db.scmBackend.deleteMany({ where: { oid: { in: oidsOf(backends) } } })
  });

export let purgeDeletedTenantPhases: PhasedJobPhase<Tenant>[] = [
  { name: 'repoWebhooks', run: deregisterTenantRepoWebhooks },
  { name: 'codeBucketContents', run: deleteTenantCodeBucketContents },
  { name: 'changeNotifications', run: deleteTenantChangeNotifications },
  { name: 'repositorySyncs', run: deleteTenantRepositorySyncs },
  { name: 'repositoryPushes', run: deleteTenantRepositoryPushes },
  { name: 'codeBuckets', run: deleteTenantCodeBuckets },
  { name: 'repositories', run: deleteTenantRepositories },
  { name: 'accounts', run: deleteTenantAccounts },
  { name: 'backendSetupSessions', run: deleteTenantBackendSetupSessions },
  { name: 'installationSessions', run: deleteTenantInstallationSessions },
  { name: 'installations', run: deleteTenantInstallations },
  { name: 'backends', run: deleteTenantBackends }
];

export let markTenantPurged = async (tenant: Tenant) => {
  await db.tenant.update({
    where: { oid: tenant.oid },
    data: { name: tenant.id, purgedAt: new Date() }
  });
};

export let purgeDeletedTenantJob = createPhasedJob<Tenant>({
  name: 'ori/tenant/purge',
  redisUrl: env.service.REDIS_URL,

  getSubject: async tenantId => {
    let tenant = await db.tenant.findUnique({ where: { id: tenantId } });
    if (tenant?.status !== 'deleted' || tenant.purgedAt) return null;

    return tenant;
  },

  phases: purgeDeletedTenantPhases,
  onComplete: markTenantPurged,

  workerOpts: { concurrency: 2, limiter: { max: 10, duration: 1000 } },
  nextPageDelay: hourlyPacedDelay
});

export let purgeDeletedTenantProcessors = purgeDeletedTenantJob.processor;
