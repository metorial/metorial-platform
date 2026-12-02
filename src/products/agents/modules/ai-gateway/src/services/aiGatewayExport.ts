import { forbiddenError, preconditionFailedError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import { db, ID } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { aiGatewayExportFilePurposeSlug, fileService, purposes } from '@metorial/module-file';
import type { ExportInterval, UsageFilter, UsageGroupBy } from '@mtsrc/ai-gateway-spec';
import { ignoreNotFound, type AiGatewayExport } from '../lib/client';
import {
  aiGatewayExportDelegatorKey,
  aiGatewayExportMimeTypes,
  parseAiGatewayExportRef,
  type AiGatewayExportFormat,
  type AiGatewayExportKind,
  type AiGatewayExportRef
} from '../lib/exportRef';
import { createGatewayPaginator } from '../lib/paginator';
import type { ScopedInstance } from '../lib/scope';
import { aiGatewayConsumerService } from './aiGatewayConsumer';
import { aiGatewayTenantService } from './aiGatewayTenant';

type ExportFile = Awaited<ReturnType<typeof fileService.getFileById>>;

export type AiGatewayExportWithFile = { export: AiGatewayExport; file: ExportFile | null };

export type AiGatewayExportFilter = Omit<UsageFilter, 'from' | 'to' | 'consumerRefs'> & {
  from?: Date;
  to?: Date;
  consumerIds?: string[];
};

let fileStamp = (date: Date) => `${date.toISOString().slice(0, 16).replaceAll(/[-:]/g, '')}Z`;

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
      interval?: ExportInterval;
      includeContent?: boolean;
    };
  }): Promise<AiGatewayExportWithFile> {
    if (d.input.kind == 'logs' && !d.canReadInferenceLogs) {
      throw new ServiceError(
        forbiddenError({
          message: 'Exporting inference logs requires access to inference logs.'
        })
      );
    }

    let { from, to, consumerIds, ...filter } = d.input.filter;
    let consumerRefs = await aiGatewayConsumerService.resolveRefs({
      instance: d.instance,
      consumerIds
    });

    let { gateway, scope } = await aiGatewayTenantService.ensure(d);
    let fileId = await ID.generateId('file');

    let gatewayExport = await gateway.export.create({
      ...scope,
      kind: d.input.kind,
      format: d.input.format,
      from,
      to,
      filter: { ...filter, consumerRefs },
      groupBy: d.input.groupBy,
      interval: d.input.interval,
      includeContent: d.input.includeContent,
      fileRef: fileId,
      createdBy: { type: d.auditScope.actor.type, id: d.auditScope.actor.id }
    });

    let file: ExportFile;
    try {
      let purpose = await purposes.ai_gateway_export;
      file = await fileService.createDelegatedFile({
        project: d.instance.project,
        instance: d.instance,
        purpose: purpose.slug,
        delegatorKey: aiGatewayExportDelegatorKey,
        delegatorRef: { exportId: gatewayExport.id } satisfies AiGatewayExportRef,
        input: {
          id: fileId,
          name: `ai-gateway-${gatewayExport.kind}-${fileStamp(gatewayExport.from)}-${fileStamp(gatewayExport.to)}.${gatewayExport.format}`,
          mimeType: aiGatewayExportMimeTypes[gatewayExport.format],
          size: 0,
          expiresAt: gatewayExport.expiresAt
        }
      });
    } catch (error) {
      await ignoreNotFound(gateway.export.cancel({ ...scope, exportId: gatewayExport.id }));
      throw error;
    }

    await Fabric.fire('ai_gateway.export.created:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      export: {
        id: gatewayExport.id,
        kind: gatewayExport.kind,
        format: gatewayExport.format,
        from: gatewayExport.from,
        to: gatewayExport.to,
        query: {
          filter: gatewayExport.filter,
          groupBy: gatewayExport.groupBy,
          interval: gatewayExport.interval
        },
        includeContent: gatewayExport.includeContent,
        expiresAt: gatewayExport.expiresAt
      }
    });

    return { export: gatewayExport, file };
  }

  list(d: { instance: ScopedInstance; ids?: string[] }) {
    return createGatewayPaginator(async page => {
      let { gateway, scope } = await aiGatewayTenantService.ensure(d);

      return await gateway.export.list({ ...scope, ids: d.ids, ...page });
    }).mapAll(exports => this.withFiles({ instance: d.instance, exports }));
  }

  async get(d: { instance: ScopedInstance; exportId: string }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);
    let gatewayExport = await gateway.export.get({ ...scope, exportId: d.exportId });

    let [withFile] = await this.withFiles({ instance: d.instance, exports: [gatewayExport] });
    return withFile!;
  }

  async getDownloadUrl(d: { file: { instanceOid: bigint | null; delegatorRef: unknown } }) {
    let ref = parseAiGatewayExportRef(d.file.delegatorRef);
    let instance = d.file.instanceOid
      ? await db.instance.findUnique({
          where: { oid: d.file.instanceOid },
          include: { organization: true, project: true }
        })
      : null;

    if (!ref || !instance) {
      throw new ServiceError(
        preconditionFailedError({ message: 'This export is no longer available.' })
      );
    }

    let { gateway, scope } = await aiGatewayTenantService.ensure({ instance });

    return await gateway.export.getDownloadUrl({ ...scope, exportId: ref.exportId });
  }

  // The file is created before the gateway knows the export's size, so it takes the size of the
  // finished export the first time it is read.
  private async withFiles(d: {
    instance: ScopedInstance;
    exports: AiGatewayExport[];
  }): Promise<AiGatewayExportWithFile[]> {
    if (!d.exports.length) return [];

    let paginator = await fileService.listFiles({
      project: d.instance.project,
      instance: d.instance,
      ids: d.exports.map(gatewayExport => gatewayExport.fileRef),
      purpose: [aiGatewayExportFilePurposeSlug],
      authorization: { type: 'privileged' }
    });
    let files = await paginator.run({ limit: d.exports.length });
    let filesById = new Map<string, ExportFile>(files.items.map(file => [file.id, file]));

    return await Promise.all(
      d.exports.map(async gatewayExport => {
        let file = filesById.get(gatewayExport.fileRef) ?? null;

        if (
          file &&
          gatewayExport.status == 'completed' &&
          Number(file.fileSize) != gatewayExport.bytes
        ) {
          file = await fileService.updateDelegatedFileSize({
            file,
            size: gatewayExport.bytes
          });
        }

        return { export: gatewayExport, file };
      })
    );
  }
}

export let aiGatewayExportService = Service.create(
  'aiGatewayExportService',
  () => new AiGatewayExportServiceImpl()
).build();
