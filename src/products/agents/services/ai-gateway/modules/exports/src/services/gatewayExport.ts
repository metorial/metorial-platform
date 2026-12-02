import {
  badRequestError,
  notFoundError,
  preconditionFailedError,
  ServiceError
} from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import { db, getId, type GatewayExport, type Instance } from '@mtsrc/ai-gateway-db';
import {
  exportRetentionDays,
  maxActiveExportsPerInstance,
  usageTimelineGroupBys,
  type ExportFormat,
  type ExportInterval,
  type ExportKind,
  type GatewayExportActor,
  type GatewayExportFilter,
  type UsageGroupBy
} from '@mtsrc/ai-gateway-spec';
import { deleteExportObjects, getExportStore } from '../lib/store';
import { exportPartQueue } from '../queues/exportPart';

let dayMs = 24 * 60 * 60 * 1000;
let defaultRangeMs = 7 * dayMs;
let downloadUrlTtlSeconds = 15 * 60;

let activeStatuses = ['queued', 'running'] as const;

let badRequest = (message: string) => new ServiceError(badRequestError({ message }));

export let resolveExportRange = (d: {
  from?: Date;
  to?: Date;
  now: Date;
  logRetentionDays: number;
}) => {
  let to = d.to && d.to < d.now ? d.to : d.now;
  let retentionStart = new Date(d.now.getTime() - d.logRetentionDays * dayMs);
  let from = d.from ?? new Date(to.getTime() - defaultRangeMs);
  if (from < retentionStart) from = retentionStart;

  if (from >= to) {
    throw badRequest(
      'The export range is empty. `from` must be before `to` and within log retention.'
    );
  }

  return { from, to };
};

export let assertExportQuery = (d: {
  kind: ExportKind;
  format: ExportFormat;
  groupBy?: UsageGroupBy;
  interval?: ExportInterval;
  includeContent?: boolean;
}) => {
  if (d.kind == 'logs' && (d.groupBy || d.interval)) {
    throw badRequest('`group_by` and `interval` only apply to usage exports.');
  }

  if (d.includeContent && (d.kind != 'logs' || d.format != 'jsonl')) {
    throw badRequest('Content can only be included in JSONL log exports.');
  }

  if (
    d.interval &&
    d.groupBy &&
    !(usageTimelineGroupBys as readonly UsageGroupBy[]).includes(d.groupBy)
  ) {
    throw badRequest(`Usage timelines cannot be grouped by \`${d.groupBy}\`.`);
  }
};

let requireStore = () => {
  let store = getExportStore();
  if (!store) {
    throw new ServiceError(
      preconditionFailedError({ message: 'Exports need object storage, which is not set up.' })
    );
  }

  return store;
};

let isLive = (gatewayExport: GatewayExport) => gatewayExport.expiresAt > new Date();

class GatewayExportServiceImpl {
  async createExport(d: {
    instance: Instance;
    input: {
      kind: ExportKind;
      format: ExportFormat;
      from?: Date;
      to?: Date;
      filter: GatewayExportFilter;
      groupBy?: UsageGroupBy;
      interval?: ExportInterval;
      includeContent?: boolean;
      fileRef: string;
      createdBy: GatewayExportActor;
    };
  }) {
    requireStore();
    assertExportQuery(d.input);

    let active = await db.gatewayExport.count({
      where: { instanceOid: d.instance.oid, status: { in: [...activeStatuses] } }
    });
    if (active >= maxActiveExportsPerInstance) {
      throw new ServiceError(
        preconditionFailedError({
          message: `An instance can run at most ${maxActiveExportsPerInstance} exports at a time. Wait for one to finish.`
        })
      );
    }

    let now = new Date();
    let range = resolveExportRange({
      from: d.input.from,
      to: d.input.to,
      now,
      logRetentionDays: d.instance.logRetentionDays
    });

    let ids = getId('gatewayExport');
    let gatewayExport = await db.gatewayExport.create({
      data: {
        ...ids,
        kind: d.input.kind,
        format: d.input.format,
        rangeFrom: range.from,
        rangeTo: range.to,
        filter: d.input.filter,
        groupBy: d.input.groupBy,
        interval: d.input.interval,
        includeContent: d.input.includeContent ?? false,
        objectKey: `exports/${d.instance.id}/${ids.id}.${d.input.format}`,
        fileRef: d.input.fileRef,
        createdBy: d.input.createdBy,
        expiresAt: new Date(now.getTime() + exportRetentionDays * dayMs),
        instanceOid: d.instance.oid
      }
    });

    await exportPartQueue.add(
      { exportId: gatewayExport.id, part: 1 },
      { id: `${gatewayExport.id}:1` }
    );

    return gatewayExport;
  }

  async getExportById(d: { instance: Instance; exportId: string }) {
    let gatewayExport = await db.gatewayExport.findFirst({
      where: { id: d.exportId, instanceOid: d.instance.oid }
    });
    if (!gatewayExport || !isLive(gatewayExport)) {
      throw new ServiceError(notFoundError('export', d.exportId));
    }

    return gatewayExport;
  }

  async listExports(d: { instance: Instance; ids?: string[] }) {
    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.gatewayExport.findMany({
            ...opts,
            where: {
              instanceOid: d.instance.oid,
              id: d.ids?.length ? { in: d.ids } : undefined,
              expiresAt: { gt: new Date() }
            }
          })
      )
    );
  }

  async cancelExport(d: { gatewayExport: GatewayExport }) {
    await db.gatewayExport.updateMany({
      where: { oid: d.gatewayExport.oid, status: { in: [...activeStatuses] } },
      data: { status: 'cancelled', leaseOwner: null, leaseExpiresAt: null }
    });

    let gatewayExport = await db.gatewayExport.findUniqueOrThrow({
      where: { oid: d.gatewayExport.oid }
    });

    let store = getExportStore();
    if (store && gatewayExport.status == 'cancelled') {
      await deleteExportObjects(store, gatewayExport);
    }

    return gatewayExport;
  }

  async getDownloadUrl(d: { gatewayExport: GatewayExport }) {
    if (d.gatewayExport.status != 'completed') {
      throw new ServiceError(
        preconditionFailedError({ message: 'The export has not finished yet.' })
      );
    }

    let store = requireStore();
    let expiresAt = new Date(
      Math.min(Date.now() + downloadUrlTtlSeconds * 1000, d.gatewayExport.expiresAt.getTime())
    );
    let ttlSeconds = Math.max(1, Math.floor((expiresAt.getTime() - Date.now()) / 1000));

    return {
      url: await store.downloadUrl(d.gatewayExport.objectKey, ttlSeconds),
      expiresAt
    };
  }
}

export let gatewayExportService = Service.create(
  'gatewayExportService',
  () => new GatewayExportServiceImpl()
).build();
