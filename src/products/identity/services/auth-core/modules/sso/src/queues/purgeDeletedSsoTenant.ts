import { hourlyPacedDelay } from '@lowerdeck/queue';
import {
  createPhasedJob,
  type PhasedJobPhase,
  RETENTION_BATCH_SIZE,
  retentionPhaseBatch
} from '@lowerdeck/retention-runner';
import { db, type SsoTenant } from '@mtsrc/auth-core-db';
import { env } from '../env';
import { jackson } from '../lib/jackson';

let jacksonProduct = 'metorial';

let selectOids = { oid: true } as const;

let oidsOf = (records: { oid: bigint }[]) => records.map(record => record.oid);

let deleteProviderConnections = async (tenant: SsoTenant) => {
  let directories = await db.ssoDirectory.findMany({
    where: { connection: { tenantOid: tenant.oid } },
    select: { internalId: true }
  });

  for (let directory of directories) {
    let res = await jackson.directorySyncController.directories.delete(directory.internalId);
    if (res.error && res.error.code !== 404) {
      throw new Error(`Could not delete SCIM directory: ${res.error.message}`);
    }
  }

  await jackson.apiController.deleteConnections({
    tenant: tenant.id,
    product: jacksonProduct
  });

  return { hasMore: false };
};

let deleteSsoUserChanges = (tenant: SsoTenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.ssoUserChange.findMany({
        where: { tenantOid: tenant.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      db.ssoUserChange.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteSsoAuths = (tenant: SsoTenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.ssoAuth.findMany({
        where: { tenantOid: tenant.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records => db.ssoAuth.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteSsoUserProfiles = (tenant: SsoTenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.ssoUserProfile.findMany({
        where: { tenantOid: tenant.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      db.ssoUserProfile.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteSsoUsers = (tenant: SsoTenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.ssoUser.findMany({
        where: { tenantOid: tenant.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records => db.ssoUser.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteUserIdentityProviders = (tenant: SsoTenant) =>
  retentionPhaseBatch({
    findMany: () =>
      db.userIdentityProvider.findMany({
        where: { ssoTenantOid: tenant.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      db.userIdentityProvider.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

export let purgeDeletedSsoTenantPhases: PhasedJobPhase<SsoTenant>[] = [
  { name: 'providerConnections', run: deleteProviderConnections },
  { name: 'userChanges', run: deleteSsoUserChanges },
  { name: 'auths', run: deleteSsoAuths },
  { name: 'userProfiles', run: deleteSsoUserProfiles },
  { name: 'users', run: deleteSsoUsers },
  { name: 'userIdentityProviders', run: deleteUserIdentityProviders }
];

// The remaining tenant children (connections, directories, groups, roles, setups, tests,
// exported delegations) are small and removed by the schema's cascades.
export let removePurgedSsoTenant = async (tenant: SsoTenant) => {
  await db.ssoTenant.deleteMany({ where: { oid: tenant.oid } });
};

export let purgeDeletedSsoTenantJob = createPhasedJob<SsoTenant>({
  name: 'ares/sso/tenant/purge',
  redisUrl: env.service.REDIS_URL,

  getSubject: async tenantId => {
    let tenant = await db.ssoTenant.findUnique({ where: { id: tenantId } });
    if (!tenant?.deletedAt) return null;

    return tenant;
  },

  phases: purgeDeletedSsoTenantPhases,
  onComplete: removePurgedSsoTenant,

  workerOpts: { concurrency: 2, limiter: { max: 10, duration: 1000 } },
  nextPageDelay: hourlyPacedDelay
});

export let purgeDeletedSsoTenantProcessor = purgeDeletedSsoTenantJob.processor;
