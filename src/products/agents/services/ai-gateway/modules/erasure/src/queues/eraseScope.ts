import { pacedDelay } from '@lowerdeck/queue';
import {
  createPhasedJob,
  RETENTION_BATCH_SIZE,
  retentionPhaseBatch,
  type PhasedJobPhase
} from '@lowerdeck/retention-runner';
import { db, type Organization } from '@mtsrc/ai-gateway-db';
import { gatewayCredentialService } from '@mtsrc/ai-gateway-module-access';
import {
  deleteOrganizationNebulaTenant,
  disableConnectionSecret
} from '@mtsrc/ai-gateway-module-credentials';
import {
  deleteInferenceContentObjects,
  getStore,
  isStoreConfigured
} from '@mtsrc/ai-gateway-store';
import { env } from '../env';

let secretBatchSize = 50;

export type ScopeKind = 'organization' | 'project' | 'instance';

export type ErasureSubject = {
  kind: ScopeKind;
  organization: Organization;
  projectOid: bigint | null;
  instanceOid: bigint | null;
  instanceIds: string[];
};

export let erasureSubjectId = (kind: ScopeKind, scopeId: string) => `${kind}:${scopeId}`;

let selectOid = { oid: true } as const;

let oidsOf = (records: { oid: bigint }[]) => records.map(record => record.oid);

let afterOid = (cursor?: string) => (cursor ? { oid: { gt: BigInt(cursor) } } : {});

let instanceScopeWhere = (subject: ErasureSubject) => {
  if (subject.kind == 'instance') return { instanceOid: subject.instanceOid! };
  if (subject.kind == 'project') return { instance: { projectOid: subject.projectOid! } };
  return { organizationOid: subject.organization.oid };
};

let projectScopeWhere = (subject: ErasureSubject) =>
  subject.kind == 'project'
    ? { projectOid: subject.projectOid! }
    : { project: { organizationOid: subject.organization.oid } };

let documentScopeFilter = (subject: ErasureSubject) =>
  subject.kind == 'organization'
    ? { organizationId: subject.organization.id }
    : { instanceId: { $in: subject.instanceIds } };

let clearTokenCache = async (subject: ErasureSubject) => {
  await gatewayCredentialService.invalidateScope({
    organizationId: subject.kind == 'organization' ? subject.organization.id : undefined,
    instanceIds: subject.instanceIds
  });

  return { hasMore: false };
};

let deleteInferenceLogs = async (subject: ErasureSubject) => {
  if (!isStoreConfigured()) return { hasMore: false };

  let store = getStore();
  await store.ready();

  return await retentionPhaseBatch({
    findMany: async () =>
      await store.inferenceLogs
        .find(documentScopeFilter(subject), { _id: 1 })
        .limit(RETENTION_BATCH_SIZE)
        .lean<{ _id: string }[]>(),
    deleteMany: documents =>
      store.inferenceLogs.deleteMany({ _id: { $in: documents.map(document => document._id) } })
  });
};

// Objects go before their documents, so a failed delete leaves the document to retry from. Payloads
// whose document was never written are not reachable here and expire with their day prefix.
let deleteInferenceContents = async (subject: ErasureSubject) => {
  if (!isStoreConfigured()) return { hasMore: false };

  let store = getStore();
  await store.ready();

  return await retentionPhaseBatch({
    findMany: async () =>
      await store.inferenceContents
        .find(documentScopeFilter(subject), { _id: 1, objectKey: 1 })
        .limit(RETENTION_BATCH_SIZE)
        .lean<{ _id: string; objectKey?: string }[]>(),
    deleteMany: async documents => {
      await deleteInferenceContentObjects(documents);
      await store.inferenceContents.deleteMany({
        _id: { $in: documents.map(document => document._id) }
      });
    }
  });
};

let deleteConnectionChecks = async (subject: ErasureSubject, cursor?: string) => {
  if (!isStoreConfigured()) return { hasMore: false };

  let store = getStore();
  await store.ready();

  return await retentionPhaseBatch({
    cursor,
    findMany: cursor =>
      db.providerConnection.findMany({
        where: { ...instanceScopeWhere(subject), ...afterOid(cursor) },
        select: { oid: true, id: true },
        orderBy: { oid: 'asc' },
        take: RETENTION_BATCH_SIZE
      }),
    getCursor: connection => connection.oid.toString(),
    deleteMany: connections =>
      store.connectionChecks.deleteMany({
        connectionId: { $in: connections.map(connection => connection.id) }
      })
  });
};

// Organization erasure deletes the whole Nebula tenant instead; narrower scopes share that
// tenant with their siblings, so their secrets are disabled and Nebula purges them later.
let disableConnectionSecrets = async (subject: ErasureSubject, cursor?: string) => {
  if (subject.kind == 'organization') return { hasMore: false };

  return await retentionPhaseBatch({
    cursor,
    batchSize: secretBatchSize,
    findMany: cursor =>
      db.providerConnection.findMany({
        where: { ...instanceScopeWhere(subject), ...afterOid(cursor) },
        select: { oid: true, nebulaSecretId: true },
        orderBy: { oid: 'asc' },
        take: secretBatchSize
      }),
    getCursor: connection => connection.oid.toString(),
    deleteMany: async connections => {
      for (let connection of connections) {
        await disableConnectionSecret({
          owner: { organization: subject.organization },
          nebulaSecretId: connection.nebulaSecretId
        });
      }
    }
  });
};

let deleteProviderConnections = (subject: ErasureSubject) =>
  retentionPhaseBatch({
    findMany: () =>
      db.providerConnection.findMany({
        where: instanceScopeWhere(subject),
        select: selectOid,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      db.providerConnection.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

// Rules cascade with their policy, so deleting policies clears both.
let deleteModelAccessPolicies = (subject: ErasureSubject) =>
  retentionPhaseBatch({
    findMany: () =>
      db.modelAccessPolicy.findMany({
        where: instanceScopeWhere(subject),
        select: selectOid,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      db.modelAccessPolicy.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let instanceRelationWhere = (subject: ErasureSubject) => {
  if (subject.kind == 'instance') return { instanceOid: subject.instanceOid! };
  if (subject.kind == 'project') return { instance: { projectOid: subject.projectOid! } };
  return { instance: { organizationOid: subject.organization.oid } };
};

// Assignments, limits and model access policies cascade with their ruleset.
let deleteRulesets = (subject: ErasureSubject) =>
  retentionPhaseBatch({
    findMany: () =>
      db.ruleset.findMany({
        where: instanceRelationWhere(subject),
        select: selectOid,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records => db.ruleset.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteConsumerGroups = (subject: ErasureSubject) =>
  retentionPhaseBatch({
    findMany: () =>
      db.consumerGroup.findMany({
        where: instanceRelationWhere(subject),
        select: selectOid,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      db.consumerGroup.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteGatewayTokens = (subject: ErasureSubject) =>
  retentionPhaseBatch({
    findMany: () =>
      db.gatewayToken.findMany({
        where: instanceScopeWhere(subject),
        select: selectOid,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      db.gatewayToken.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });

let deleteVirtualModels = (subject: ErasureSubject) =>
  retentionPhaseBatch({
    findMany: () =>
      db.virtualModel.findMany({
        where: instanceScopeWhere(subject),
        select: selectOid,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: async records => {
      let oids = oidsOf(records);

      await db.virtualModel.updateMany({
        where: { oid: { in: oids } },
        data: { currentVersionOid: null }
      });
      await db.virtualModelVersion.deleteMany({ where: { virtualModelOid: { in: oids } } });
      await db.virtualModel.deleteMany({ where: { oid: { in: oids } } });
    }
  });

// Open windows can still receive charges, so they are left to the seal cron and deleted on a
// later pass once complete. Billing must pull the final windows before erasure starts.
let deleteBillingWindows = async (subject: ErasureSubject) => {
  if (subject.kind == 'instance') return { hasMore: false };

  let result = await retentionPhaseBatch({
    findMany: () =>
      db.billingWindow.findMany({
        where: { ...projectScopeWhere(subject), status: 'complete' },
        select: selectOid,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records =>
      db.billingWindow.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });
  if (result.hasMore) return result;

  let open = await db.billingWindow.count({
    where: { ...projectScopeWhere(subject), status: 'open' }
  });
  return { hasMore: open > 0 };
};

let deleteNebulaTenant = async (subject: ErasureSubject) => {
  if (subject.kind != 'organization') return { hasMore: false };

  let result = await deleteOrganizationNebulaTenant({ organization: subject.organization });
  return { hasMore: result.status != 'deleted' };
};

let deleteScopeRows = async (subject: ErasureSubject) => {
  if (subject.kind == 'instance') {
    await db.instance.deleteMany({ where: { oid: subject.instanceOid! } });
    return { hasMore: false };
  }

  let instances = await retentionPhaseBatch({
    findMany: () =>
      db.instance.findMany({
        where:
          subject.kind == 'project'
            ? { projectOid: subject.projectOid! }
            : { organizationOid: subject.organization.oid },
        select: selectOid,
        take: RETENTION_BATCH_SIZE
      }),
    deleteMany: records => db.instance.deleteMany({ where: { oid: { in: oidsOf(records) } } })
  });
  if (instances.hasMore) return instances;

  if (subject.kind == 'project') {
    await db.project.deleteMany({ where: { oid: subject.projectOid! } });
    return { hasMore: false };
  }

  await db.project.deleteMany({ where: { organizationOid: subject.organization.oid } });
  await db.organization.deleteMany({ where: { oid: subject.organization.oid } });

  return { hasMore: false };
};

export let eraseScopePhases: PhasedJobPhase<ErasureSubject>[] = [
  { name: 'tokenCache', run: clearTokenCache },
  { name: 'inferenceLogs', run: deleteInferenceLogs },
  { name: 'inferenceContents', run: deleteInferenceContents },
  { name: 'connectionChecks', run: deleteConnectionChecks },
  { name: 'connectionSecrets', run: disableConnectionSecrets },
  { name: 'providerConnections', run: deleteProviderConnections },
  { name: 'modelAccessPolicies', run: deleteModelAccessPolicies },
  { name: 'rulesets', run: deleteRulesets },
  { name: 'consumerGroups', run: deleteConsumerGroups },
  { name: 'gatewayTokens', run: deleteGatewayTokens },
  { name: 'virtualModels', run: deleteVirtualModels },
  { name: 'billingWindows', run: deleteBillingWindows },
  { name: 'nebulaTenant', run: deleteNebulaTenant },
  { name: 'scopeRows', run: deleteScopeRows }
];

let loadSubject = async (subjectId: string): Promise<ErasureSubject | null> => {
  let separator = subjectId.indexOf(':');
  let kind = subjectId.slice(0, separator) as ScopeKind;
  let scopeId = subjectId.slice(separator + 1);

  if (kind == 'organization') {
    let organization = await db.organization.findUnique({ where: { id: scopeId } });
    if (!organization?.erasingAt) return null;

    let instances = await db.instance.findMany({
      where: { organizationOid: organization.oid },
      select: { id: true }
    });

    return {
      kind,
      organization,
      projectOid: null,
      instanceOid: null,
      instanceIds: instances.map(instance => instance.id)
    };
  }

  if (kind == 'project') {
    let project = await db.project.findUnique({
      where: { id: scopeId },
      include: { organization: true, instances: { select: { id: true } } }
    });
    if (!project?.erasingAt) return null;

    return {
      kind,
      organization: project.organization,
      projectOid: project.oid,
      instanceOid: null,
      instanceIds: project.instances.map(instance => instance.id)
    };
  }

  let instance = await db.instance.findUnique({
    where: { id: scopeId },
    include: { organization: true }
  });
  if (!instance?.erasingAt) return null;

  return {
    kind: 'instance',
    organization: instance.organization,
    projectOid: instance.projectOid,
    instanceOid: instance.oid,
    instanceIds: [instance.id]
  };
};

export let eraseScopeJob = createPhasedJob<ErasureSubject>({
  name: 'aig/scope/erase',
  redisUrl: env.service.REDIS_URL,

  getSubject: loadSubject,
  phases: eraseScopePhases,

  workerOpts: { concurrency: 2, limiter: { max: 10, duration: 1000 } },
  nextPageDelay: () => pacedDelay({ baseMs: 2_000, jitterMs: 3_000 })
});
