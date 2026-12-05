import { combineQueueProcessors, createObjectDeleteQueue } from '@lowerdeck/queue';
import {
  createPhasedJob,
  type PhasedJobPhase,
  RETENTION_BATCH_SIZE,
  retentionPhaseBatch
} from '@lowerdeck/retention-runner';
import { db, type Tenant } from '@mtsrc/mcp-runtime-db';
import { env } from '@mtsrc/mcp-runtime-env';
import { storage } from '@mtsrc/mcp-runtime-storage';

let page = { select: { oid: true }, take: RETENTION_BATCH_SIZE } as const;

let oidsOf = (records: { oid: bigint }[]) => records.map(record => record.oid);

let ownServer = (tenant: Tenant) => ({ server: { tenantOid: tenant.oid } });

let ownedOrOnOwnServer = (tenant: Tenant) => ({
  OR: [{ tenantOid: tenant.oid }, ownServer(tenant)]
});

let connectionWhere = (tenant: Tenant) => ({
  OR: [{ tenantOid: tenant.oid }, { serverVersion: ownServer(tenant) }]
});

let phase = (
  name: string,
  d: {
    find: (tenant: Tenant) => Promise<{ oid: bigint }[]>;
    remove: (oids: bigint[]) => Promise<unknown>;
  }
): PhasedJobPhase<Tenant> => ({
  name,
  run: tenant =>
    retentionPhaseBatch({
      findMany: () => d.find(tenant),
      deleteMany: records => d.remove(oidsOf(records))
    })
});

// The only phase that keeps what it reads: the rows go in a later phase, so it pages by id.
let deleteConnectionLogObjects = async (tenant: Tenant, cursor?: string) => {
  let connections = await db.serverConnection.findMany({
    where: {
      ...connectionWhere(tenant),
      isLogsInStorage: true,
      id: cursor ? { gt: cursor } : undefined
    },
    orderBy: { id: 'asc' },
    take: RETENTION_BATCH_SIZE,
    select: { id: true, logBucket: { select: { bucket: true } } }
  });
  if (connections.length === 0) return { hasMore: false };

  let byBucket: Record<string, string[]> = {};
  for (let connection of connections) {
    (byBucket[connection.logBucket.bucket] ??= []).push(`logs/${connection.id}/data`);
  }
  for (let [bucket, keys] of Object.entries(byBucket)) {
    await tenantPurgeObjectQueue.enqueue(bucket, keys);
  }

  return {
    hasMore: connections.length === RETENTION_BATCH_SIZE,
    cursor: connections[connections.length - 1]!.id
  };
};

export let tenantPurgePhases: PhasedJobPhase<Tenant>[] = [
  { name: 'connectionLogObjects', run: deleteConnectionLogObjects },

  phase('connectionLogRows', {
    find: tenant =>
      db.serverConnectionLogsTemp.findMany({
        where: { serverConnection: connectionWhere(tenant) },
        ...page
      }),
    remove: oids => db.serverConnectionLogsTemp.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('functionServerInvocations', {
    find: tenant =>
      db.functionServerInvocation.findMany({
        where: {
          OR: [
            { tenantOid: tenant.oid },
            { functionServer: ownServer(tenant) },
            { connection: connectionWhere(tenant) }
          ]
        },
        ...page
      }),
    remove: oids => db.functionServerInvocation.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('serverDiscoveries', {
    find: tenant =>
      db.serverDiscovery.findMany({
        where: { OR: [{ tenantOid: tenant.oid }, { serverVersion: ownServer(tenant) }] },
        ...page
      }),
    remove: oids => db.serverDiscovery.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('serverConnections', {
    find: tenant => db.serverConnection.findMany({ where: connectionWhere(tenant), ...page }),
    remove: oids => db.serverConnection.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('serverOAuthSetups', {
    find: tenant =>
      db.serverOAuthSetup.findMany({ where: ownedOrOnOwnServer(tenant), ...page }),
    remove: oids => db.serverOAuthSetup.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('serverAuthConfigExports', {
    find: tenant =>
      db.serverAuthConfigExport.findMany({
        where: { serverAuthConfig: ownedOrOnOwnServer(tenant) },
        ...page
      }),
    remove: oids => db.serverAuthConfigExport.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('serverAuthConfigs', {
    find: tenant =>
      db.serverAuthConfig.findMany({ where: ownedOrOnOwnServer(tenant), ...page }),
    remove: oids => db.serverAuthConfig.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('serverOAuthCredentials', {
    find: tenant =>
      db.serverOAuthCredentials.findMany({ where: ownedOrOnOwnServer(tenant), ...page }),
    remove: oids => db.serverOAuthCredentials.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('remoteOAuthAuthTokens', {
    find: tenant =>
      db.remoteOAuthConnectionAuthToken.findMany({
        where: ownedOrOnOwnServer(tenant),
        ...page
      }),
    remove: oids =>
      db.remoteOAuthConnectionAuthToken.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('remoteOAuthConnections', {
    find: tenant =>
      db.remoteOAuthConnection.findMany({ where: ownedOrOnOwnServer(tenant), ...page }),
    remove: oids => db.remoteOAuthConnection.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('delegatedOAuthAuthTokens', {
    find: tenant =>
      db.delegatedOAuthConnectionAuthToken.findMany({
        where: ownedOrOnOwnServer(tenant),
        ...page
      }),
    remove: oids =>
      db.delegatedOAuthConnectionAuthToken.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('delegatedOAuthConnections', {
    find: tenant =>
      db.delegatedOAuthConnection.findMany({ where: ownedOrOnOwnServer(tenant), ...page }),
    remove: oids => db.delegatedOAuthConnection.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('serverInstanceConfigurations', {
    find: tenant =>
      db.serverInstanceConfiguration.findMany({ where: { tenantOid: tenant.oid }, ...page }),
    remove: oids => db.serverInstanceConfiguration.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('serverConfigs', {
    find: tenant => db.serverConfig.findMany({ where: ownedOrOnOwnServer(tenant), ...page }),
    remove: oids => db.serverConfig.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('upcomingFunctionServers', {
    find: tenant =>
      db.upcomingFunctionServer.findMany({ where: ownedOrOnOwnServer(tenant), ...page }),
    remove: oids => db.upcomingFunctionServer.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('serverVersions', {
    find: tenant => db.serverVersion.findMany({ where: ownServer(tenant), ...page }),
    remove: oids => db.serverVersion.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('serverDeploymentSteps', {
    find: tenant =>
      db.serverDeploymentStep.findMany({ where: { deployment: ownServer(tenant) }, ...page }),
    remove: oids => db.serverDeploymentStep.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('serverDeployments', {
    find: tenant => db.serverDeployment.findMany({ where: ownServer(tenant), ...page }),
    remove: oids => db.serverDeployment.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('delegatedOAuthConfigs', {
    find: tenant => db.delegatedOAuthConfig.findMany({ where: ownServer(tenant), ...page }),
    remove: oids => db.delegatedOAuthConfig.deleteMany({ where: { oid: { in: oids } } })
  }),

  // The deployed functions live in the project's Function Bay tenant, which the orchestrator
  // deletes right after this one.
  phase('functionServers', {
    find: tenant => db.functionServer.findMany({ where: ownServer(tenant), ...page }),
    remove: oids => db.functionServer.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('remoteOAuthConfigs', {
    find: tenant => db.remoteOAuthConfig.findMany({ where: ownServer(tenant), ...page }),
    remove: oids => db.remoteOAuthConfig.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('serverSpecifications', {
    find: tenant => db.serverSpecification.findMany({ where: ownServer(tenant), ...page }),
    remove: oids => db.serverSpecification.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('servers', {
    find: tenant => db.server.findMany({ where: { tenantOid: tenant.oid }, ...page }),
    remove: oids => db.server.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('containerRepositoryTagVersions', {
    find: tenant =>
      db.containerRepositoryTagVersion.findMany({
        where: {
          OR: [
            { repositoryTag: { tenantOid: tenant.oid } },
            { repositoryTag: { repository: { tenantOid: tenant.oid } } },
            { repositoryVersion: { tenantOid: tenant.oid } },
            { repositoryVersion: { repository: { tenantOid: tenant.oid } } }
          ]
        },
        ...page
      }),
    remove: oids =>
      db.containerRepositoryTagVersion.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('containerRepositoryTagDiscoveryErrors', {
    find: tenant =>
      db.containerRepositoryTagDiscoveryError.findMany({
        where: {
          OR: [
            { repositoryTag: { tenantOid: tenant.oid } },
            { repositoryTag: { repository: { tenantOid: tenant.oid } } }
          ]
        },
        ...page
      }),
    remove: oids =>
      db.containerRepositoryTagDiscoveryError.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('containerRepositoryTags', {
    find: tenant =>
      db.containerRepositoryTag.findMany({
        where: { OR: [{ tenantOid: tenant.oid }, { repository: { tenantOid: tenant.oid } }] },
        ...page
      }),
    remove: oids => db.containerRepositoryTag.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('containerRepositoryVersions', {
    find: tenant =>
      db.containerRepositoryVersion.findMany({
        where: { OR: [{ tenantOid: tenant.oid }, { repository: { tenantOid: tenant.oid } }] },
        ...page
      }),
    remove: oids => db.containerRepositoryVersion.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('containerRepositories', {
    find: tenant =>
      db.containerRepository.findMany({
        where: { OR: [{ tenantOid: tenant.oid }, { registry: { tenantOid: tenant.oid } }] },
        ...page
      }),
    remove: oids => db.containerRepository.deleteMany({ where: { oid: { in: oids } } })
  }),

  phase('containerRegistries', {
    find: tenant =>
      db.containerRegistry.findMany({ where: { tenantOid: tenant.oid }, ...page }),
    remove: oids => db.containerRegistry.deleteMany({ where: { oid: { in: oids } } })
  }),

  // Nebula-delegated ciphertext lives in the shared secret-store tenant, purged last by the
  // orchestrator.
  phase('secrets', {
    find: tenant => db.secret.findMany({ where: { tenantOid: tenant.oid }, ...page }),
    remove: oids => db.secret.deleteMany({ where: { oid: { in: oids } } })
  })
];

export let markTenantPurged = async (tenant: Tenant) => {
  await db.tenant.update({
    where: { oid: tenant.oid },
    data: { name: tenant.id, dynamicOAuthCallbackUrlOverride: null, purgedAt: new Date() }
  });
};

export let tenantPurgeObjectQueue = createObjectDeleteQueue({
  name: 'shut/tenant/purge/object',
  redisUrl: env.service.REDIS_URL,
  deleteObject: (bucket, key) => storage.deleteObject(bucket, key)
});

export let tenantPurgeJob = createPhasedJob<Tenant>({
  name: 'shut/tenant/purge',
  redisUrl: env.service.REDIS_URL,

  getSubject: async tenantId => {
    let tenant = await db.tenant.findUnique({ where: { id: tenantId } });
    if (tenant?.status !== 'deleted' || tenant.purgedAt) return null;

    return tenant;
  },

  phases: tenantPurgePhases,
  onComplete: markTenantPurged,

  workerOpts: { concurrency: 2, limiter: { max: 10, duration: 1000 } }
});

export let tenantPurgeProcessors = combineQueueProcessors([
  tenantPurgeJob.processor,
  tenantPurgeObjectQueue.processor
]);
