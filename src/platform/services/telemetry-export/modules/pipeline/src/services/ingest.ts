import { badRequestError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import { db, snowflake, withTransaction } from '@mtsrc/telemetry-export-db';
import { scopeService } from '@mtsrc/telemetry-export-module-scope';
import {
  type ExportRecord,
  type ExportRecordInput,
  getExportSource,
  maxRecordsPerPush,
  type SourceKind
} from '@mtsrc/telemetry-export-spec';
import { encodeChunk } from '../lib/chunk';
import { enqueueDelivery } from '../queues/deliver';

let maxChunkBytes = 16_000_000;

export type PushResult =
  | { status: 'accepted'; seq: string }
  | { status: 'duplicate'; seq: string }
  | { status: 'no_subscribers'; seq: null };

let isUniqueViolation = (error: unknown) =>
  typeof error == 'object' && error !== null && (error as { code?: string }).code == 'P2002';

class IngestServiceImpl {
  async push(d: {
    organizationId: string;
    source: SourceKind;
    idempotencyKey: string;
    records: ExportRecordInput[];
  }): Promise<PushResult> {
    if (!getExportSource(d.source)) throw new ServiceError(notFoundError('source'));

    if (d.records.length == 0 || d.records.length > maxRecordsPerPush) {
      throw new ServiceError(
        badRequestError({
          message: `A push must contain between 1 and ${maxRecordsPerPush} records.`,
          code: 'invalid_record_count'
        })
      );
    }

    let organization = await scopeService.getOrganization({
      organizationId: d.organizationId
    });

    if (d.records.some(record => record.organizationId != organization.id)) {
      throw new ServiceError(
        badRequestError({
          message: 'Every record must belong to the organization it is pushed for.',
          code: 'organization_mismatch'
        })
      );
    }

    await scopeService.assertScopeIds({
      organization,
      projectIds: d.records.flatMap(record => (record.projectId ? [record.projectId] : [])),
      instanceIds: d.records.flatMap(record => (record.instanceId ? [record.instanceId] : []))
    });

    let source = await db.source.findUnique({
      where: { organizationOid_kind: { organizationOid: organization.oid, kind: d.source } },
      include: {
        targets: {
          where: { destination: { status: 'active', deletedAt: null } },
          select: { oid: true }
        }
      }
    });

    if (!source || source.status != 'active' || source.targets.length == 0) {
      return { status: 'no_subscribers', seq: null };
    }

    let records: ExportRecord[] = d.records.map(record => ({ ...record, source: d.source }));
    let chunk = encodeChunk(records);

    if (chunk.byteSize > maxChunkBytes) {
      throw new ServiceError(
        badRequestError({
          message: 'The pushed records are too large. Push them in smaller batches.',
          code: 'push_too_large'
        })
      );
    }

    let result: PushResult;
    try {
      result = await withTransaction(async db => {
        let existing = await db.chunk.findUnique({
          where: {
            sourceOid_idempotencyKey: {
              sourceOid: source.oid,
              idempotencyKey: d.idempotencyKey
            }
          },
          select: { seq: true }
        });
        if (existing) return { status: 'duplicate' as const, seq: existing.seq.toString() };

        // Incrementing the head takes the source row lock, so chunks commit in sequence order
        // and a reader never sees a later sequence before an earlier one.
        let head = await db.source.update({
          where: { oid: source.oid },
          data: { headSeq: { increment: 1 } },
          select: { headSeq: true }
        });

        await db.chunk.create({
          data: {
            oid: snowflake.nextId(),
            organizationOid: organization.oid,
            sourceOid: source.oid,
            seq: head.headSeq,
            idempotencyKey: d.idempotencyKey,
            recordCount: records.length,
            byteSize: chunk.byteSize,
            firstSourceKey: records[0]!.sourceKey,
            lastSourceKey: records[records.length - 1]!.sourceKey,
            data: chunk.data
          }
        });

        return { status: 'accepted' as const, seq: head.headSeq.toString() };
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;

      let existing = await db.chunk.findUniqueOrThrow({
        where: {
          sourceOid_idempotencyKey: { sourceOid: source.oid, idempotencyKey: d.idempotencyKey }
        },
        select: { seq: true }
      });
      return { status: 'duplicate', seq: existing.seq.toString() };
    }

    if (result.status == 'accepted') {
      await enqueueDelivery(source.targets.map(target => target.oid));
    }

    return result;
  }
}

export let ingestService = Service.create(
  'ingestService',
  () => new IngestServiceImpl()
).build();
