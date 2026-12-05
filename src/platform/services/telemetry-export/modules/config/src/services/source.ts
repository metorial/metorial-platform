import { badRequestError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import {
  db,
  getId,
  withTransaction,
  type Organization,
  type Source,
  type SourceStatus
} from '@mtsrc/telemetry-export-db';
import { scopeService } from '@mtsrc/telemetry-export-module-scope';
import {
  exportSources,
  getExportSource,
  normalizeSourceFilter,
  type SourceFilter,
  type SourceKind
} from '@mtsrc/telemetry-export-spec';
import { destinationService } from './destination';

export let sourceInclude = {
  targets: { include: { destination: true }, orderBy: { oid: 'asc' } }
} as const;

export type TargetInput = {
  destinationId: string;
  skipThroughSourceKey?: string | null;
  isPausedDueToError?: boolean;
  lastErrorMessage?: string | null;
};

class SourceServiceImpl {
  async listSources(d: { organization: Organization }) {
    let rows = await db.source.findMany({
      where: { organizationOid: d.organization.oid },
      include: sourceInclude
    });

    return Object.values(exportSources).map(definition => ({
      definition,
      source: rows.find(row => row.kind == definition.kind) ?? null
    }));
  }

  async getSource(d: { organization: Organization; kind: SourceKind }) {
    let source = await db.source.findUnique({
      where: { organizationOid_kind: { organizationOid: d.organization.oid, kind: d.kind } },
      include: sourceInclude
    });

    return { definition: getExportSource(d.kind), source };
  }

  async updateSource(d: {
    organization: Organization;
    kind: SourceKind;
    input: {
      status?: SourceStatus;
      filter?: SourceFilter;
      destinationIds?: string[];
      targets?: TargetInput[];
    };
    allowUnavailable?: boolean;
  }) {
    let definition = getExportSource(d.kind);
    if (!definition) throw new ServiceError(notFoundError('source'));

    if (!definition.available && !d.allowUnavailable) {
      throw new ServiceError(
        badRequestError({
          message: `${definition.name} export is not available yet.`,
          code: 'source_not_available'
        })
      );
    }

    let filter =
      d.input.filter === undefined ? undefined : normalizeSourceFilter(d.input.filter);
    if (filter) {
      await scopeService.assertScopeIds({
        organization: d.organization,
        projectIds: filter.projectIds ?? [],
        instanceIds: filter.instanceIds ?? []
      });
    }

    let targets: TargetInput[] | undefined =
      d.input.targets ?? d.input.destinationIds?.map(destinationId => ({ destinationId }));
    let destinations = targets
      ? await destinationService.resolveDestinationIds({
          organization: d.organization,
          destinationIds: targets.map(target => target.destinationId)
        })
      : null;

    await withTransaction(async db => {
      let source = await db.source.upsert({
        where: { organizationOid_kind: { organizationOid: d.organization.oid, kind: d.kind } },
        create: {
          ...getId('source'),
          organizationOid: d.organization.oid,
          kind: d.kind,
          status: d.input.status ?? 'inactive',
          filter: filter ?? {}
        },
        update: { status: d.input.status, filter }
      });

      if (!targets || !destinations) return;

      let existing = await db.target.findMany({ where: { sourceOid: source.oid } });
      let wanted = new Map(
        targets.map(target => [
          destinations.find(destination => destination.id == target.destinationId)!.oid,
          target
        ])
      );

      let removed = existing.filter(target => !wanted.has(target.destinationOid));
      if (removed.length) {
        await db.target.deleteMany({
          where: { oid: { in: removed.map(target => target.oid) } }
        });
      }

      // New targets start at the current head: they only receive records pushed from now on.
      let current = await db.source.findUniqueOrThrow({ where: { oid: source.oid } });

      for (let [destinationOid, target] of wanted) {
        if (existing.some(row => row.destinationOid == destinationOid)) continue;

        await db.target.create({
          data: {
            ...getId('target'),
            organizationOid: d.organization.oid,
            sourceOid: source.oid,
            destinationOid,
            cursorSeq: current.headSeq,
            skipThroughSourceKey: target.skipThroughSourceKey ?? null,
            isPausedDueToError: target.isPausedDueToError ?? false,
            pausedAt: target.isPausedDueToError ? new Date() : null,
            lastErrorMessage: target.lastErrorMessage ?? null,
            lastErrorAt: target.lastErrorMessage ? new Date() : null
          }
        });
      }
    });

    return await this.getSource({ organization: d.organization, kind: d.kind });
  }

  async listTargets(d: { organization: Organization; source: Source }) {
    return await db.target.findMany({
      where: { sourceOid: d.source.oid, organizationOid: d.organization.oid },
      include: { destination: true, source: true },
      orderBy: { oid: 'asc' }
    });
  }
}

export let sourceService = Service.create(
  'sourceService',
  () => new SourceServiceImpl()
).build();
