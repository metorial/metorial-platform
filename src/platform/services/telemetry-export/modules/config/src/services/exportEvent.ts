import { Service } from '@lowerdeck/service';
import { db, getId, type Destination, type ExportEventType } from '@mtsrc/telemetry-export-db';

let maxPageSize = 100;

class ExportEventServiceImpl {
  async record(d: {
    organizationOid: bigint;
    destinationOid?: bigint | null;
    targetOid?: bigint | null;
    type: ExportEventType;
    message?: string | null;
    details?: Record<string, unknown> | null;
  }) {
    return await db.exportEvent.create({
      data: {
        ...getId('exportEvent'),
        organizationOid: d.organizationOid,
        destinationOid: d.destinationOid ?? null,
        targetOid: d.targetOid ?? null,
        type: d.type,
        message: d.message ?? null,
        details: d.details ?? undefined
      },
      include: { target: { include: { source: true } } }
    });
  }

  async listForDestination(d: { destination: Destination; limit?: number; before?: string }) {
    let before = d.before
      ? await db.exportEvent.findFirst({
          where: { id: d.before, destinationOid: d.destination.oid },
          select: { oid: true }
        })
      : null;

    return await db.exportEvent.findMany({
      where: {
        destinationOid: d.destination.oid,
        oid: before ? { lt: before.oid } : undefined
      },
      orderBy: { oid: 'desc' },
      take: Math.min(d.limit ?? 50, maxPageSize),
      include: { target: { include: { source: true } } }
    });
  }
}

export let exportEventService = Service.create(
  'exportEventService',
  () => new ExportEventServiceImpl()
).build();
