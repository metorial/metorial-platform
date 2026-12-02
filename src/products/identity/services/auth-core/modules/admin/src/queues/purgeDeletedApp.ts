import { pacedDelay } from '@lowerdeck/queue';
import {
  createPhasedJob,
  type PhasedJobPhase,
  RETENTION_BATCH_SIZE,
  type RetentionPhaseResult,
  retentionPhaseBatch
} from '@lowerdeck/retention-runner';
import { type App, db } from '@mtsrc/auth-core-db';
import { ssoTenantService } from '@mtsrc/auth-core-module-sso';
import { env } from '../env';

let SSO_TENANT_BATCH_SIZE = 50;

let selectOids = { oid: true } as const;

let oidsOf = (records: { oid: bigint }[]) => records.map(record => record.oid);

let deleteSsoTenants = async (app: App): Promise<RetentionPhaseResult> => {
  let tenants = await db.ssoTenant.findMany({
    where: { appOid: app.oid },
    select: { id: true },
    take: SSO_TENANT_BATCH_SIZE
  });
  if (!tenants.length) return { hasMore: false };

  for (let tenant of tenants) {
    await ssoTenantService.deleteTenant({ tenantId: tenant.id });
  }

  return { hasMore: true };
};

let deleteScimOperations = (app: App) =>
  retentionPhaseBatch({
    findMany: () =>
      db.ssoScimOperation.findMany({
        where: { appOid: app.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      db.ssoScimOperation.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteAuthAttempts = (app: App) =>
  retentionPhaseBatch({
    findMany: () =>
      db.authAttempt.findMany({
        where: { appOid: app.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      db.authAttempt.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteAuthIntents = (app: App) =>
  retentionPhaseBatch({
    findMany: () =>
      db.authIntent.findMany({
        where: { appOid: app.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      db.authIntent.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteSessions = (app: App) =>
  retentionPhaseBatch({
    findMany: () =>
      db.authDeviceUserSession.findMany({
        where: { appOid: app.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      db.authDeviceUserSession.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteUsers = (app: App) =>
  retentionPhaseBatch({
    findMany: () =>
      db.user.findMany({
        where: { appOid: app.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records => db.user.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteUserEmails = (app: App) =>
  retentionPhaseBatch({
    findMany: () =>
      db.userEmail.findMany({
        where: { appOid: app.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records => db.userEmail.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteEmailDomains = (app: App) =>
  retentionPhaseBatch({
    findMany: () =>
      db.emailDomain.findMany({
        where: { appOid: app.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      db.emailDomain.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteAuditLogs = (app: App) =>
  retentionPhaseBatch({
    findMany: () =>
      db.auditLog.findMany({
        where: { appOid: app.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records => db.auditLog.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteAccounts = (app: App) =>
  retentionPhaseBatch({
    findMany: () =>
      db.account.findMany({
        where: { appOid: app.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records => db.account.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteImportedDelegations = (app: App) =>
  retentionPhaseBatch({
    findMany: () =>
      db.ssoImportedDelegation.findMany({
        where: { appOid: app.oid },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      db.ssoImportedDelegation.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteOAuthIdentityProviders = (app: App) =>
  retentionPhaseBatch({
    findMany: () =>
      db.userIdentityProvider.findMany({
        where: { oauthProvider: { appOid: app.oid } },
        select: selectOids,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      db.userIdentityProvider.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteAppConfiguration = async (app: App) => {
  await db.app.update({ where: { oid: app.oid }, data: { defaultTenantOid: null } });

  await db.accessGroupAssignment.deleteMany({ where: { appOid: app.oid } });
  await db.accessGroup.deleteMany({ where: { appOid: app.oid } });
  await db.appOAuthProvider.deleteMany({ where: { appOid: app.oid } });
  await db.tenant.deleteMany({ where: { appOid: app.oid } });

  return { hasMore: false };
};

export let purgeDeletedAppPhases: PhasedJobPhase<App>[] = [
  { name: 'ssoTenants', run: deleteSsoTenants },
  { name: 'scimOperations', run: deleteScimOperations },
  { name: 'authAttempts', run: deleteAuthAttempts },
  { name: 'authIntents', run: deleteAuthIntents },
  { name: 'sessions', run: deleteSessions },
  { name: 'users', run: deleteUsers },
  { name: 'userEmails', run: deleteUserEmails },
  { name: 'emailDomains', run: deleteEmailDomains },
  { name: 'auditLogs', run: deleteAuditLogs },
  { name: 'accounts', run: deleteAccounts },
  { name: 'importedDelegations', run: deleteImportedDelegations },
  { name: 'oauthIdentityProviders', run: deleteOAuthIdentityProviders },
  { name: 'configuration', run: deleteAppConfiguration }
];

export let markAppPurged = async (app: App) => {
  await db.app.update({
    where: { oid: app.oid },
    data: {
      defaultRedirectUrl: '',
      redirectDomains: [],
      registeredDomains: [],
      registeredDomainOwner: null,
      purgedAt: new Date()
    }
  });
};

export let purgeDeletedAppJob = createPhasedJob<App>({
  name: 'ares/app/purge',
  redisUrl: env.service.REDIS_URL,

  getSubject: async appId => {
    let app = await db.app.findUnique({ where: { id: appId } });
    if (app?.status !== 'deleted' || app.purgedAt) return null;

    return app;
  },

  phases: purgeDeletedAppPhases,
  onComplete: markAppPurged,

  workerOpts: { concurrency: 2, limiter: { max: 10, duration: 1000 } },
  nextPageDelay: () => pacedDelay({ baseMs: 2_000, jitterMs: 3_000 })
});

export let purgeDeletedAppProcessor = purgeDeletedAppJob.processor;
