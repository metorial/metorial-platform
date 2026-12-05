import { pacedDelay } from '@lowerdeck/queue';
import {
  createPhasedJob,
  RETENTION_BATCH_SIZE,
  retentionPhaseBatch,
  type PhasedJobPhase
} from '@lowerdeck/retention-runner';
import type { Organization, Prisma } from '@mtsrc/agent-tracking-db';
import { db } from '@mtsrc/agent-tracking-db';
import { eraseEntitiesChunk } from '@mtsrc/agent-tracking-module-entities';
import { ingestCredentialService } from '@mtsrc/agent-tracking-module-ingest-access';
import { getExportStore } from '@mtsrc/agent-tracking-module-query';
import { recordErasureService } from '@mtsrc/agent-tracking-module-records';
import { getCoordinationRedis, redisKey } from '@mtsrc/agent-tracking-redis';
import { env } from '../env';

let exportBatchSize = 50;
let redisScanCount = 1000;

export type ScopeKind = 'organization' | 'project' | 'instance';

export type ScopeErasureSubject = {
  kind: ScopeKind;
  organization: Organization;
  projectOid: bigint | null;
  projectId: string | null;
  instanceOid: bigint | null;
  instanceId: string | null;
  instanceIds: string[];
};

type PhaseResult = { hasMore: boolean; cursor?: string };

type OidDelegate = {
  findMany(args: {
    where: object;
    select: { oid: true };
    take: number;
  }): Promise<{ oid: bigint }[]>;
  deleteMany(args: { where: { oid: { in: bigint[] } } }): Promise<unknown>;
};

export let scopeErasureSubjectId = (kind: ScopeKind, scopeId: string) => `${kind}:${scopeId}`;

let oidsOf = (records: { oid: bigint }[]) => records.map(record => record.oid);

let deleteRows =
  (delegate: OidDelegate, where: object | null) => async (): Promise<PhaseResult> => {
    if (!where) return { hasMore: false };

    return await retentionPhaseBatch({
      findMany: () =>
        delegate.findMany({ where, select: { oid: true }, take: RETENTION_BATCH_SIZE }),
      deleteMany: records => delegate.deleteMany({ where: { oid: { in: oidsOf(records) } } })
    });
  };

let rowsPhase = (
  name: string,
  delegate: OidDelegate,
  whereFor: (subject: ScopeErasureSubject) => object | null
): PhasedJobPhase<ScopeErasureSubject> => ({
  name,
  run: subject => deleteRows(delegate, whereFor(subject))()
});

let organizationOnly = (subject: ScopeErasureSubject) =>
  subject.kind == 'organization' ? { organizationOid: subject.organization.oid } : null;

let instanceScopeWhere = (subject: ScopeErasureSubject) => {
  if (subject.kind == 'instance') return { instanceOid: subject.instanceOid! };
  if (subject.kind == 'project') return { instance: { projectOid: subject.projectOid! } };
  return { organizationOid: subject.organization.oid };
};

let attributionRuleWhere = (
  subject: ScopeErasureSubject
): Prisma.AttributionRuleWhereInput => {
  if (subject.kind == 'instance') return { scopeInstanceOid: subject.instanceOid! };
  if (subject.kind == 'project') {
    return {
      OR: [
        { scopeProjectOid: subject.projectOid! },
        { scopeInstance: { projectOid: subject.projectOid! } }
      ]
    };
  }
  return { organizationOid: subject.organization.oid };
};

let rebuildRunWhere = (subject: ScopeErasureSubject): Prisma.RebuildRunWhereInput => {
  if (subject.kind == 'instance') return { instanceOid: subject.instanceOid! };
  if (subject.kind == 'project') {
    return {
      OR: [
        { projectOid: subject.projectOid! },
        { instance: { projectOid: subject.projectOid! } }
      ]
    };
  }
  return { organizationOid: subject.organization.oid };
};

let projectOwnedWhere = (subject: ScopeErasureSubject) => {
  if (subject.kind == 'instance') return null;
  if (subject.kind == 'project') return { projectOid: subject.projectOid! };
  return { organizationOid: subject.organization.oid };
};

let queryExportWhere = (subject: ScopeErasureSubject): Prisma.QueryExportWhereInput => {
  let organizationOid = subject.organization.oid;

  if (subject.kind == 'instance') {
    return {
      organizationOid,
      scope: { path: ['instanceIds'], array_contains: [subject.instanceId!] }
    };
  }
  if (subject.kind == 'project') {
    return {
      organizationOid,
      scope: { path: ['projectIds'], array_contains: [subject.projectId!] }
    };
  }
  return { organizationOid };
};

let recordScope = (subject: ScopeErasureSubject) => ({
  organizationId: subject.organization.id,
  projectId: subject.projectId ?? undefined,
  instanceId: subject.instanceId ?? undefined
});

let clearCredentialCache = async (subject: ScopeErasureSubject) => {
  await ingestCredentialService.invalidateScope({
    organizationId: subject.kind == 'organization' ? subject.organization.id : undefined,
    instanceIds: subject.instanceIds
  });

  return { hasMore: false };
};

let eraseRecords = async (subject: ScopeErasureSubject, cursor?: string) => {
  let result = await recordErasureService.eraseScopeStep({
    scope: recordScope(subject),
    instanceIds: subject.instanceIds,
    step: cursor ? Number(cursor) : 0
  });

  return { hasMore: result.hasMore, cursor: String(result.step) };
};

// Ingest tokens go before entities: an entity a token is bound to is only archived, not deleted.
let eraseEntities = async (subject: ScopeErasureSubject, cursor?: string) => {
  let result = await eraseEntitiesChunk({ ...recordScope(subject), cursor });

  return result.cursor ? { hasMore: true, cursor: result.cursor } : { hasMore: false };
};

// Entities outside the scope (still bound to a token elsewhere) only lose the scope reference.
let detachEntities = async (subject: ScopeErasureSubject) => {
  if (subject.kind == 'instance') {
    await db.entity.updateMany({
      where: { scopeInstanceOid: subject.instanceOid! },
      data: { scopeInstanceOid: null }
    });
  }

  if (subject.kind == 'project') {
    await db.entity.updateMany({
      where: { scopeProjectOid: subject.projectOid! },
      data: { scopeProjectOid: null }
    });
    await db.entity.updateMany({
      where: { scopeInstance: { projectOid: subject.projectOid! } },
      data: { scopeInstanceOid: null }
    });
  }

  return { hasMore: false };
};

let eraseQueryExports = async (subject: ScopeErasureSubject) => {
  let where = queryExportWhere(subject);
  let store = getExportStore();

  await db.queryExport.updateMany({
    where: { ...where, status: { in: ['queued', 'running'] } },
    data: { status: 'cancelled', leaseOwner: null, leaseExpiresAt: null }
  });

  return await retentionPhaseBatch({
    batchSize: exportBatchSize,
    findMany: () =>
      db.queryExport.findMany({
        where,
        select: { oid: true, objectKey: true, uploadId: true },
        take: exportBatchSize
      }),
    deleteMany: async exports => {
      for (let record of exports) {
        if (!store) break;

        if (record.uploadId) {
          await store.abort(record.objectKey, record.uploadId).catch(() => {});
        }
        await store.delete(record.objectKey);
      }

      await db.queryExport.deleteMany({ where: { oid: { in: oidsOf(exports) } } });
    }
  });
};

// Organization-wide keys only; everything keyed by session or credential expires on its own.
let eraseRedisKeys = async (subject: ScopeErasureSubject, cursor?: string) => {
  if (subject.kind != 'organization') return { hasMore: false };

  let organizationId = subject.organization.id;
  let redis = getCoordinationRedis();
  let patterns = [redisKey('ent', organizationId, '*'), redisKey('link', organizationId, '*')];

  let [patternIndex, scanCursor] = (cursor ?? '0:0').split(':').map(Number) as [
    number,
    number
  ];
  let pattern = patterns[patternIndex];

  if (pattern) {
    let [next, keys] = await redis.scan(
      String(scanCursor),
      'MATCH',
      pattern,
      'COUNT',
      redisScanCount
    );
    if (keys.length) await redis.del(...keys);

    let nextCursor = next == '0' ? `${patternIndex + 1}:0` : `${patternIndex}:${next}`;
    return { hasMore: true, cursor: nextCursor };
  }

  await redis.del(
    redisKey('attribution', 'version', organizationId),
    redisKey('pricing', 'version', organizationId),
    redisKey('atq', 'running', organizationId)
  );

  return { hasMore: false };
};

let eraseScopeRows = async (subject: ScopeErasureSubject) => {
  if (subject.kind == 'instance') {
    await db.instance.deleteMany({ where: { oid: subject.instanceOid! } });
    return { hasMore: false };
  }

  let instances = await deleteRows(
    db.instance,
    subject.kind == 'project'
      ? { projectOid: subject.projectOid! }
      : { organizationOid: subject.organization.oid }
  )();
  if (instances.hasMore) return instances;

  if (subject.kind == 'project') {
    await db.project.deleteMany({ where: { oid: subject.projectOid! } });
    return { hasMore: false };
  }

  await db.project.deleteMany({ where: { organizationOid: subject.organization.oid } });
  await db.organization.deleteMany({ where: { oid: subject.organization.oid } });

  return { hasMore: false };
};

export let eraseScopePhases: PhasedJobPhase<ScopeErasureSubject>[] = [
  { name: 'credentialCache', run: clearCredentialCache },
  { name: 'records', run: eraseRecords },
  rowsPhase('ingestTokens', db.ingestToken, instanceScopeWhere),
  rowsPhase('ingestSources', db.ingestSource, instanceScopeWhere),
  { name: 'entities', run: eraseEntities },
  { name: 'detachEntities', run: detachEntities },
  rowsPhase('attributionRules', db.attributionRule, attributionRuleWhere),
  rowsPhase('rebuildRuns', db.rebuildRun, rebuildRunWhere),
  rowsPhase('billingDeclarations', db.billingDeclaration, projectOwnedWhere),
  rowsPhase('priceOverrides', db.priceOverride, projectOwnedWhere),
  rowsPhase('entityIdentifiers', db.entityIdentifier, organizationOnly),
  rowsPhase('entityLinks', db.entityLink, organizationOnly),
  rowsPhase('pendingMemberships', db.pendingMembership, organizationOnly),
  rowsPhase('mergeSuggestions', db.mergeSuggestion, organizationOnly),
  rowsPhase('classifierLabels', db.classifierLabel, organizationOnly),
  rowsPhase('remainingEntities', db.entity, organizationOnly),
  rowsPhase('entityKinds', db.entityKind, organizationOnly),
  { name: 'queryExports', run: eraseQueryExports },
  { name: 'redisKeys', run: eraseRedisKeys },
  { name: 'scopeRows', run: eraseScopeRows }
];

let loadSubject = async (subjectId: string): Promise<ScopeErasureSubject | null> => {
  let separator = subjectId.indexOf(':');
  let kind = subjectId.slice(0, separator) as ScopeKind;
  let scopeId = subjectId.slice(separator + 1);

  if (kind == 'organization') {
    let organization = await db.organization.findUnique({
      where: { id: scopeId },
      include: { instances: { select: { id: true } } }
    });
    if (!organization?.erasingAt) return null;

    let { instances, ...rest } = organization;

    return {
      kind,
      organization: rest,
      projectOid: null,
      projectId: null,
      instanceOid: null,
      instanceId: null,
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
      projectId: project.id,
      instanceOid: null,
      instanceId: null,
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
    projectId: null,
    instanceOid: instance.oid,
    instanceId: instance.id,
    instanceIds: [instance.id]
  };
};

export let eraseScopeJob = createPhasedJob<ScopeErasureSubject>({
  name: 'at/scope/erase',
  redisUrl: env.service.REDIS_URL,

  getSubject: loadSubject,
  phases: eraseScopePhases,

  workerOpts: { concurrency: 2, limiter: { max: 10, duration: 1000 } },
  nextPageDelay: () => pacedDelay({ baseMs: 2_000, jitterMs: 3_000 })
});
