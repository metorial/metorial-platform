import { createCron } from '@lowerdeck/cron';
import { combineQueueProcessors, deleteInChunks } from '@lowerdeck/queue';
import { db } from '@mtsrc/telemetry-export-db';
import { env } from '../env';

let deleteChunkSize = 500;
let deliveryRunRetentionDays = 14;
let exportEventRetentionDays = 90;

let daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60_000);

// A chunk can go once every target of its source is past it, or once it is older than the
// retention window, whichever comes first. A source without targets keeps nothing.
export let deleteExpiredChunks = async (d: { cutoff: Date }) =>
  await deleteInChunks({
    chunkSize: deleteChunkSize,
    maxChunks: 100,
    selectKeys: async limit => {
      let rows = await db.$queryRaw<{ oid: bigint }[]>`
        SELECT c.oid
        FROM "Chunk" c
        LEFT JOIN LATERAL (
          SELECT min(t."cursorSeq") AS "minCursor", count(*) AS "targetCount"
          FROM "Target" t
          WHERE t."sourceOid" = c."sourceOid"
        ) progress ON true
        WHERE c."createdAt" < ${d.cutoff}
          OR progress."targetCount" = 0
          OR c.seq <= progress."minCursor"
        ORDER BY c.oid
        LIMIT ${limit}
      `;

      return rows.map(row => row.oid);
    },
    deleteKeys: async oids => await db.chunk.deleteMany({ where: { oid: { in: oids } } })
  });

export let retentionCron = createCron(
  {
    name: 'telemetry-export/retention',
    cron: '*/10 * * * *',
    redisUrl: env.service.REDIS_URL
  },
  async () => {
    await deleteExpiredChunks({
      cutoff: new Date(Date.now() - env.pipeline.chunkRetentionHours * 60 * 60_000)
    });

    await deleteInChunks({
      chunkSize: deleteChunkSize,
      selectKeys: async limit =>
        (
          await db.deliveryRun.findMany({
            where: { createdAt: { lt: daysAgo(deliveryRunRetentionDays) } },
            select: { oid: true },
            take: limit
          })
        ).map(row => row.oid),
      deleteKeys: async oids =>
        await db.deliveryRun.deleteMany({ where: { oid: { in: oids } } })
    });

    await deleteInChunks({
      chunkSize: deleteChunkSize,
      selectKeys: async limit =>
        (
          await db.exportEvent.findMany({
            where: { createdAt: { lt: daysAgo(exportEventRetentionDays) } },
            select: { oid: true },
            take: limit
          })
        ).map(row => row.oid),
      deleteKeys: async oids =>
        await db.exportEvent.deleteMany({ where: { oid: { in: oids } } })
    });
  }
);

export let retentionQueueProcessor = combineQueueProcessors([retentionCron]);
