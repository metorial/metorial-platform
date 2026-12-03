import {
  conflictError,
  notFoundError,
  preconditionFailedError,
  ServiceError
} from '@lowerdeck/error';
import { LockAcquisitionError } from '@lowerdeck/lock';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import { UnifiedApiKey } from '@metorial/api-keys';
import type { AuditScope } from '@metorial/audit-scope';
import {
  addAfterTransactionHook,
  db,
  ID,
  withTransaction,
  type AgentTrackingIngestSource,
  type AgentTrackingIngestSourceStatus,
  type Instance,
  type Organization,
  type Project
} from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { createLock } from '@metorial/lock';
import {
  agentTrackingSyncService,
  getAgentTracking,
  getAgentTrackingIngestPublicUrl,
  ignoreNotFound,
  requireAgentTracking,
  requireIngestUrl,
  toServiceFamily,
  type AgentTracking,
  type AgentTrackingCallOpts,
  type AgentTrackingClientFamily
} from '@metorial/module-agent-tracking-sync';
import { revokeIngestSourceQueue } from '../queues/revokeIngestSources';
import { issuedKeyContentPolicy } from '../lib/contentPolicy';
import { issueCallOpts, issueInScope } from '../lib/issue';

let orphanRevokeCallOpts: AgentTrackingCallOpts = { timeoutMs: 3_000 };
// No retry and a long timeout: the new secret is committed before the response, so a lost response loses it.
let rotateCallOpts: AgentTrackingCallOpts = { timeoutMs: 15_000, retry: false };
let rotateLockOpts = { durationMs: 30_000, acquisitionTimeoutMs: 20_000, retryCount: 100 };
let lastUsedAtCallOpts: AgentTrackingCallOpts = {
  timeoutMs: 2_000,
  retry: false,
  captureErrors: false
};

let ingestSourceInclude = {
  instance: { include: { organization: true } }
} as const;

let rotateLock = createLock({ name: 'agent-tracking/ingest-source/rotate' });

type IngestSourceLastUse = {
  lastUsedAt: Date | null;
  lastUsedStatus: 'used' | 'never_used' | 'unknown';
};

type IngestSourceRecord = AgentTrackingIngestSource & {
  instance: Instance & { organization: Organization };
};

let lastUseOf = (lastUsedAt: Date | null): IngestSourceLastUse =>
  lastUsedAt
    ? { lastUsedAt: new Date(lastUsedAt), lastUsedStatus: 'used' }
    : { lastUsedAt: null, lastUsedStatus: 'never_used' };

let cannotRotateRevokedError = () =>
  new ServiceError(
    preconditionFailedError({ message: 'A revoked ingestion key cannot be rotated.' })
  );

let rotatedConcurrentlyError = () =>
  new ServiceError(
    conflictError({
      message: 'This ingestion key was rotated by another request at the same time.',
      hint: 'Reload the key and rotate it again if you still need a new secret.'
    })
  );

class AgentTrackingIngestSourceServiceImpl {
  async createIngestSource(d: {
    organization: Organization;
    project: Project;
    instance: Instance;
    auditScope: AuditScope;
    input: { name: string; clientFamily: AgentTrackingClientFamily };
  }) {
    let { agentTracking, created, ingestUrl } = await issueInScope({
      organization: d.organization,
      project: d.project,
      instance: d.instance,
      entity: 'agent_tracking.ingest_source',
      beforeChange: () =>
        Fabric.fire('agent_tracking.ingest_source.created:before', {
          organization: d.organization,
          instance: d.instance,
          input: d.input,
          auditScope: d.auditScope
        }),
      create: agentTracking =>
        agentTracking.ingestSource.create(
          {
            organizationId: d.organization.id,
            instanceId: d.instance.id,
            name: d.input.name,
            family: toServiceFamily(d.input.clientFamily),
            contentPolicy: issuedKeyContentPolicy
          },
          issueCallOpts
        )
    });

    try {
      let ingestSource = await withTransaction(async db => {
        let ingestSource = await db.agentTrackingIngestSource.create({
          data: {
            id: await ID.generateId('agentTrackingIngestSource'),
            serviceIngestSourceId: created.id,
            name: d.input.name,
            clientFamily: d.input.clientFamily,
            secretRedacted: UnifiedApiKey.redact(created.secret),
            instanceOid: d.instance.oid
          },
          include: ingestSourceInclude
        });

        await Fabric.fire('agent_tracking.ingest_source.created:after', {
          ingestSource,
          auditScope: d.auditScope
        });

        // A missed backfill is caught by the daily reconcile; it must not cost the secret.
        addAfterTransactionHook(() =>
          agentTrackingSyncService.backfillRoster({ organization: d.organization })
        );

        return ingestSource;
      });

      return {
        ingestSource,
        secret: created.secret,
        ingestUrl,
        lastUsedAt: null,
        lastUsedStatus: 'never_used' as const
      };
    } catch (error) {
      await this.revokeUnmirroredIngestSource({
        agentTracking,
        organization: d.organization,
        serviceIngestSourceId: created.id
      });

      throw error;
    }
  }

  async getIngestSourceById(d: { instance: Instance; ingestSourceId: string }) {
    let ingestSource = await db.agentTrackingIngestSource.findFirst({
      where: { id: d.ingestSourceId, instanceOid: d.instance.oid },
      include: ingestSourceInclude
    });
    if (!ingestSource) {
      throw new ServiceError(notFoundError('agent_tracking.ingest_source', d.ingestSourceId));
    }

    return ingestSource;
  }

  async describeIngestSource(d: { ingestSource: IngestSourceRecord }) {
    let [view] = await this.describe([d.ingestSource]);

    return view!;
  }

  async listIngestSources(d: {
    instance: Instance;
    statuses?: AgentTrackingIngestSourceStatus[];
  }) {
    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.agentTrackingIngestSource.findMany({
            ...opts,
            where: {
              instanceOid: d.instance.oid,
              status: d.statuses ? { in: d.statuses } : 'active'
            },
            include: ingestSourceInclude
          })
      )
    ).mapAll(ingestSources => this.describe(ingestSources));
  }

  async revokeIngestSource(d: { ingestSource: IngestSourceRecord; auditScope: AuditScope }) {
    let ingestSource = await withTransaction(async db => {
      let revoked = await db.agentTrackingIngestSource.updateMany({
        where: { oid: d.ingestSource.oid, status: 'active' },
        data: { status: 'revoked', revokedAt: new Date() }
      });

      let ingestSource = await db.agentTrackingIngestSource.findUniqueOrThrow({
        where: { oid: d.ingestSource.oid },
        include: ingestSourceInclude
      });
      if (!revoked.count) return ingestSource;

      await Fabric.fire('agent_tracking.ingest_source.revoked:after', {
        ingestSource,
        previousIngestSource: d.ingestSource,
        auditScope: d.auditScope
      });

      addAfterTransactionHook(() =>
        revokeIngestSourceQueue.add(
          { ingestSourceId: ingestSource.id },
          { id: ingestSource.id }
        )
      );

      return ingestSource;
    });

    return await this.describeIngestSource({ ingestSource });
  }

  async rotateIngestSource(d: { ingestSource: IngestSourceRecord; auditScope: AuditScope }) {
    if (d.ingestSource.status != 'active') throw cannotRotateRevokedError();

    let agentTracking = requireAgentTracking();
    let ingestUrl = requireIngestUrl();

    // Each rotation replaces the secret the one before it returned, so a caller that loaded the
    // key before another rotation finished must not rotate it again.
    try {
      return await rotateLock.usingLock(
        d.ingestSource.id,
        async () => {
          let current = await db.agentTrackingIngestSource.findUniqueOrThrow({
            where: { oid: d.ingestSource.oid }
          });
          if (current.status != 'active') throw cannotRotateRevokedError();
          if (current.updatedAt.getTime() != d.ingestSource.updatedAt.getTime()) {
            throw rotatedConcurrentlyError();
          }

          await Fabric.fire('agent_tracking.ingest_source.rotated:before', {
            ingestSource: d.ingestSource,
            auditScope: d.auditScope
          });

          let rotated = await agentTracking.ingestSource.rotate(
            {
              organizationId: d.ingestSource.instance.organization.id,
              ingestSourceId: d.ingestSource.serviceIngestSourceId
            },
            rotateCallOpts
          );

          let ingestSource = await withTransaction(async db => {
            let updated = await db.agentTrackingIngestSource.updateMany({
              where: { oid: d.ingestSource.oid, status: 'active' },
              data: { secretRedacted: UnifiedApiKey.redact(rotated.secret) }
            });
            if (!updated.count) throw cannotRotateRevokedError();

            let ingestSource = await db.agentTrackingIngestSource.findUniqueOrThrow({
              where: { oid: d.ingestSource.oid },
              include: ingestSourceInclude
            });

            await Fabric.fire('agent_tracking.ingest_source.rotated:after', {
              ingestSource,
              previousIngestSource: d.ingestSource,
              auditScope: d.auditScope
            });

            return ingestSource;
          });

          return {
            ingestSource,
            secret: rotated.secret,
            ingestUrl,
            ...lastUseOf(rotated.lastUsedAt)
          };
        },
        rotateLockOpts
      );
    } catch (error) {
      if (error instanceof LockAcquisitionError && error.isContention) {
        throw rotatedConcurrentlyError();
      }

      throw error;
    }
  }

  private async describe(ingestSources: IngestSourceRecord[]) {
    let ingestUrl = getAgentTrackingIngestPublicUrl();

    let lastUses = await Promise.all(
      ingestSources.map(ingestSource => this.fetchLastUse(ingestSource))
    );

    return ingestSources.map((ingestSource, index) => ({
      ingestSource,
      ingestUrl,
      ...lastUses[index]!,
      secret: null
    }));
  }

  // Last use is display only: listing and revoking must work while the service cannot answer.
  private async fetchLastUse(ingestSource: IngestSourceRecord): Promise<IngestSourceLastUse> {
    let unknown = { lastUsedAt: null, lastUsedStatus: 'unknown' } as const;

    let agentTracking = getAgentTracking();
    if (!agentTracking) return unknown;

    try {
      let remote = await agentTracking.ingestSource.get(
        {
          organizationId: ingestSource.instance.organization.id,
          ingestSourceId: ingestSource.serviceIngestSourceId
        },
        lastUsedAtCallOpts
      );

      return lastUseOf(remote.lastUsedAt);
    } catch {
      return unknown;
    }
  }

  private async revokeUnmirroredIngestSource(d: {
    agentTracking: AgentTracking;
    organization: Organization;
    serviceIngestSourceId: string;
  }) {
    try {
      await ignoreNotFound(
        d.agentTracking.ingestSource.revoke(
          { organizationId: d.organization.id, ingestSourceId: d.serviceIngestSourceId },
          orphanRevokeCallOpts
        )
      );
    } catch {}
  }
}

export let agentTrackingIngestSourceService = Service.create(
  'agentTrackingIngestSourceService',
  () => new AgentTrackingIngestSourceServiceImpl()
).build();
