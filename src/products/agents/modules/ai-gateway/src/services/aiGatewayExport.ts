import {
  badRequestError,
  forbiddenError,
  notFoundError,
  preconditionFailedError,
  ServiceError
} from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import { db, withTransaction, type File, type FileLink } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import {
  aiGatewayExportFilePurposeSlug,
  fileLinkService,
  fileService,
  purposes
} from '@metorial/module-file';
import {
  usageTimelineGroupBys,
  type UsageFilter,
  type UsageGroupBy,
  type UsageTimelineGroupBy
} from '@mtsrc/ai-gateway-spec';
import type { AiGateway } from '../lib/client';
import {
  breakdownCsvColumns,
  breakdownRowToRecord,
  csvLine,
  csvRecordLine,
  exportLogChunks,
  jsonLine,
  timelineCsvColumns,
  timelineRowToRecord,
  toByteStream,
  type ExportRecord
} from '../lib/exportEncoding';
import {
  aiGatewayExportDelegatorKey,
  parseAiGatewayExportRef,
  type AiGatewayExportFormat,
  type AiGatewayExportKind,
  type AiGatewayExportRef
} from '../lib/exportRef';
import type { ScopedInstance } from '../lib/scope';
import { aiGatewayConsumerService } from './aiGatewayConsumer';
import { aiGatewayTenantService } from './aiGatewayTenant';

let dayMs = 24 * 60 * 60 * 1000;

export let aiGatewayExportExpiryMs = 7 * dayMs;
export let aiGatewayExportDefaultRangeMs = 7 * dayMs;
export let aiGatewayExportMaxRows = 1_000_000;

let logPageSize = 2000;
let contentLogPageSize = 100;
let breakdownRowLimit = 100;

let mimeTypes: Record<AiGatewayExportFormat, string> = {
  csv: 'text/csv; charset=utf-8',
  jsonl: 'application/x-ndjson'
};

type ExportFile = Pick<File, 'id' | 'delegatorRef' | 'createdAt' | 'expiresAt'>;

type ExportFileLink = Pick<FileLink, 'id' | 'key' | 'expiresAt'>;

export type AiGatewayExport = AiGatewayExportRef & {
  id: string;
  fileLink: ExportFileLink | null;
  createdAt: Date;
  expiresAt: Date;
};

export type AiGatewayExportFilter = Omit<UsageFilter, 'from' | 'to' | 'consumerRefs'> & {
  from?: Date;
  to?: Date;
  consumerIds?: string[];
};

let isTimelineGroupBy = (groupBy: UsageGroupBy): groupBy is UsageTimelineGroupBy =>
  (usageTimelineGroupBys as readonly UsageGroupBy[]).includes(groupBy);

let fileStamp = (date: Date) => `${date.toISOString().slice(0, 16).replaceAll(/[-:]/g, '')}Z`;

export let resolveAiGatewayExportRange = (d: {
  from?: Date;
  to?: Date;
  now: Date;
  logRetentionDays: number;
}) => {
  let to = d.to && d.to < d.now ? d.to : d.now;
  let retentionStart = new Date(d.now.getTime() - d.logRetentionDays * dayMs);
  let from = d.from ?? new Date(to.getTime() - aiGatewayExportDefaultRangeMs);
  if (from < retentionStart) from = retentionStart;

  if (from >= to) {
    throw new ServiceError(
      badRequestError({
        message:
          'The export range is empty. `from` must be before `to` and within log retention.'
      })
    );
  }

  return { from, to };
};

export let assertAiGatewayExportQuery = (d: {
  kind: AiGatewayExportKind;
  format: AiGatewayExportFormat;
  groupBy?: UsageGroupBy;
  interval?: string;
  includeContent?: boolean;
  canReadInferenceLogs: boolean;
}) => {
  if (d.kind == 'logs') {
    if (!d.canReadInferenceLogs) {
      throw new ServiceError(
        forbiddenError({
          message: 'Exporting inference logs requires access to inference logs.'
        })
      );
    }

    if (d.groupBy || d.interval) {
      throw new ServiceError(
        badRequestError({ message: '`group_by` and `interval` only apply to usage exports.' })
      );
    }
  }

  if (d.includeContent && (d.kind != 'logs' || d.format != 'jsonl')) {
    throw new ServiceError(
      badRequestError({ message: 'Content can only be included in JSONL log exports.' })
    );
  }

  if (d.interval && d.groupBy && !isTimelineGroupBy(d.groupBy)) {
    throw new ServiceError(
      badRequestError({ message: `Usage timelines cannot be grouped by \`${d.groupBy}\`.` })
    );
  }
};

class AiGatewayExportServiceImpl {
  async create(d: {
    instance: ScopedInstance;
    auditScope: AuditScope;
    canReadInferenceLogs: boolean;
    input: {
      kind: AiGatewayExportKind;
      format: AiGatewayExportFormat;
      filter: AiGatewayExportFilter;
      groupBy?: UsageGroupBy;
      interval?: AiGatewayExportRef['query']['interval'];
      includeContent?: boolean;
    };
  }) {
    assertAiGatewayExportQuery({ ...d.input, canReadInferenceLogs: d.canReadInferenceLogs });

    let { gateway, scope } = await aiGatewayTenantService.ensure(d);
    let gatewayInstance = await gateway.instance.get(scope);

    let now = new Date();
    let range = resolveAiGatewayExportRange({
      from: d.input.filter.from,
      to: d.input.filter.to,
      now,
      logRetentionDays: gatewayInstance.logRetentionDays
    });

    let { consumerIds, ...filter } = d.input.filter;
    let consumerRefs = consumerIds
      ? await Promise.all(
          consumerIds.map(consumerId =>
            aiGatewayConsumerService.resolveRef({ instance: d.instance, consumerId })
          )
        )
      : undefined;

    let ref: AiGatewayExportRef = {
      instanceId: d.instance.id,
      kind: d.input.kind,
      format: d.input.format,
      query: {
        filter: { ...filter, consumerRefs, ...range },
        groupBy: d.input.groupBy,
        interval: d.input.interval
      },
      includeContent: d.input.includeContent ?? false,
      createdBy: { type: d.auditScope.actor.type, id: d.auditScope.actor.id }
    };

    let expiresAt = new Date(now.getTime() + aiGatewayExportExpiryMs);
    let purpose = await purposes.ai_gateway_export;

    let created = await withTransaction(async () => {
      let file = await fileService.createDelegatedFile({
        project: d.instance.project,
        instance: d.instance,
        purpose: purpose.slug,
        delegatorKey: aiGatewayExportDelegatorKey,
        delegatorRef: ref,
        input: {
          name: `ai-gateway-${ref.kind}-${fileStamp(range.from)}-${fileStamp(range.to)}.${ref.format}`,
          mimeType: mimeTypes[ref.format],
          size: 0,
          expiresAt
        }
      });

      let fileLink = await fileLinkService.createFileLink({
        project: d.instance.project,
        instance: d.instance,
        file,
        input: { expiresAt }
      });

      return { file, fileLink };
    });

    let aiGatewayExport = this.toExport(created.file, created.fileLink)!;

    await Fabric.fire('ai_gateway.export.created:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      export: {
        id: aiGatewayExport.id,
        kind: ref.kind,
        format: ref.format,
        from: range.from,
        to: range.to,
        query: ref.query,
        includeContent: ref.includeContent,
        expiresAt
      }
    });

    return aiGatewayExport;
  }

  async list(d: { instance: ScopedInstance }) {
    let paginator = await fileService.listFiles({
      project: d.instance.project,
      instance: d.instance,
      purpose: [aiGatewayExportFilePurposeSlug],
      expiresAt: { gt: new Date() },
      authorization: { type: 'privileged' }
    });

    return paginator.mapAll(async files => {
      let links = await this.linksFor({ instance: d.instance, files });

      return files
        .map(file => this.toExport(file, links.get(file.id) ?? null))
        .filter((value): value is AiGatewayExport => value !== null);
    });
  }

  async get(d: { instance: ScopedInstance; exportId: string }) {
    let file = await fileService
      .getFileById({
        project: d.instance.project,
        instance: d.instance,
        fileId: d.exportId,
        authorization: { type: 'privileged' }
      })
      .catch(() => null);

    let aiGatewayExport =
      file &&
      file.status == 'active' &&
      file.purpose.slug == aiGatewayExportFilePurposeSlug &&
      (!file.expiresAt || file.expiresAt > new Date())
        ? this.toExport(
            file,
            (await this.linksFor({ instance: d.instance, files: [file] })).get(file.id) ?? null
          )
        : null;

    if (!aiGatewayExport) {
      throw new ServiceError(notFoundError('ai_gateway_export', d.exportId));
    }

    return aiGatewayExport;
  }

  // Everything that can fail runs before the stream is handed out, so a broken export is an error
  // response rather than a 200 that stops halfway.
  async open(d: { file: { instanceOid: bigint | null; delegatorRef: unknown } }) {
    let ref = parseAiGatewayExportRef(d.file.delegatorRef);
    let instance = d.file.instanceOid
      ? await db.instance.findUnique({
          where: { oid: d.file.instanceOid },
          include: { organization: true, project: true }
        })
      : null;

    if (!ref || !instance || instance.id != ref.instanceId) {
      throw new ServiceError(
        preconditionFailedError({ message: 'This export can no longer be generated.' })
      );
    }

    let { gateway, scope } = await aiGatewayTenantService.ensure({ instance });
    let context = { gateway, scope, instance, ref };

    let chunks =
      ref.kind == 'logs' ? await this.logChunks(context) : await this.usageChunks(context);

    return { mimeType: mimeTypes[ref.format], stream: toByteStream(chunks) };
  }

  private async logChunks(d: {
    gateway: AiGateway;
    scope: { organizationId: string; instanceId: string };
    ref: AiGatewayExportRef;
  }) {
    let includeContent = d.ref.format == 'jsonl' && d.ref.includeContent;

    return await exportLogChunks({
      format: d.ref.format,
      pageSize: includeContent ? contentLogPageSize : logPageSize,
      maxRows: aiGatewayExportMaxRows,
      fetchPage: page =>
        d.gateway.inferenceLog.exportPage({
          ...d.scope,
          filter: d.ref.query.filter,
          includeContent,
          ...page
        })
    });
  }

  private async usageChunks(d: {
    gateway: AiGateway;
    scope: { organizationId: string; instanceId: string };
    instance: ScopedInstance;
    ref: AiGatewayExportRef;
  }) {
    let { filter, groupBy, interval } = d.ref.query;

    let lines: string[];

    if (interval) {
      let timeline = await d.gateway.inferenceLog.usageTimeline({
        ...d.scope,
        filter,
        interval,
        groupBy: groupBy && isTimelineGroupBy(groupBy) ? groupBy : undefined
      });

      let labels = await this.usageLabels({
        instance: d.instance,
        groupBy,
        keys: timeline.keys
      });

      let records = timeline.buckets.flatMap(bucket =>
        groupBy
          ? Object.entries(bucket.series).map(([key, usage]) =>
              timelineRowToRecord({
                start: bucket.start,
                key,
                label: labels.get(key) ?? null,
                usage
              })
            )
          : [
              timelineRowToRecord({
                start: bucket.start,
                key: null,
                label: null,
                usage: bucket.total
              })
            ]
      );

      lines = this.recordLines(d.ref.format, timelineCsvColumns, records);
    } else {
      let breakdown = await d.gateway.inferenceLog.usageBreakdown({
        ...d.scope,
        filter,
        groupBy,
        limit: groupBy ? breakdownRowLimit : undefined
      });

      let rows = groupBy
        ? [
            ...breakdown.rows,
            ...(breakdown.other ? [{ ...breakdown.other, label: null }] : [])
          ]
        : [{ ...breakdown.total, label: null }];

      let labels = await this.usageLabels({ instance: d.instance, groupBy, keys: rows });

      let records = rows.map(({ label, ...row }) =>
        breakdownRowToRecord(row, row.key === null ? null : (labels.get(row.key) ?? null))
      );

      lines = this.recordLines(d.ref.format, breakdownCsvColumns, records);
    }

    return (async function* () {
      yield lines.join('');
    })();
  }

  private recordLines<Columns extends readonly string[]>(
    format: AiGatewayExportFormat,
    columns: Columns,
    records: ExportRecord<Columns>[]
  ) {
    return format == 'csv'
      ? [csvLine(columns), ...records.map(record => csvRecordLine(columns, record))]
      : records.map(record => jsonLine(record));
  }

  // The gateway labels what it owns; consumers live in the core database.
  private async usageLabels(d: {
    instance: ScopedInstance;
    groupBy?: UsageGroupBy;
    keys: { key: string | null; label: string | null }[];
  }) {
    let labels = new Map(
      d.keys
        .filter(
          (entry): entry is { key: string; label: string } => !!entry.key && !!entry.label
        )
        .map(entry => [entry.key, entry.label])
    );

    if (d.groupBy == 'consumer') {
      let consumers = await aiGatewayConsumerService.findForRefs({
        instance: d.instance,
        refs: d.keys.map(entry => entry.key)
      });

      for (let entry of d.keys) {
        let consumer = consumers.get(entry.key);
        if (entry.key && consumer?.name) labels.set(entry.key, consumer.name);
      }
    }

    return labels;
  }

  private async linksFor(d: { instance: ScopedInstance; files: ExportFile[] }) {
    if (!d.files.length) return new Map<string, ExportFileLink>();

    let paginator = await fileLinkService.listFileLinks({
      project: d.instance.project,
      instance: d.instance,
      fileIds: d.files.map(file => file.id)
    });
    let links = await paginator.run({ limit: 100 });

    return new Map<string, ExportFileLink>(links.items.map(link => [link.file.id, link]));
  }

  private toExport(file: ExportFile, fileLink: ExportFileLink | null): AiGatewayExport | null {
    let ref = parseAiGatewayExportRef(file.delegatorRef);
    if (!ref || !file.expiresAt) return null;

    return {
      ...ref,
      id: file.id,
      fileLink: fileLink && {
        id: fileLink.id,
        key: fileLink.key,
        expiresAt: fileLink.expiresAt
      },
      createdAt: file.createdAt,
      expiresAt: file.expiresAt
    };
  }
}

export let aiGatewayExportService = Service.create(
  'aiGatewayExportService',
  () => new AiGatewayExportServiceImpl()
).build();
