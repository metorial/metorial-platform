import { createCron } from '@lowerdeck/cron';
import { combineQueueProcessors, createQueue } from '@lowerdeck/queue';
import { db } from '@mtsrc/telemetry-export-db';
import { onDeliveryRequested } from '@mtsrc/telemetry-export-module-config';
import { env } from '../env';
import { deliverTarget } from '../internal/deliverTarget';

let scavengePageSize = 500;
let leaseRetryDelayMs = 3_000;

export let deliverQueue = createQueue<{ targetOid: string }>({
  name: 'telemetry-export/deliver',
  redisUrl: env.service.REDIS_URL,
  workerOpts: { concurrency: 20, limiter: { max: 100, duration: 1000 } }
});

export let enqueueDelivery = async (targetOids: bigint[]) => {
  if (!targetOids.length) return;

  await deliverQueue.addMany(targetOids.map(oid => ({ targetOid: oid.toString() })));
};

onDeliveryRequested(enqueueDelivery);

export let deliverProcessor = deliverQueue.process(async data => {
  let result = await deliverTarget({ targetOid: BigInt(data.targetOid) });

  if (result == 'leased') {
    // Another worker holds the lease and may have finished its last read before our records
    // committed. One delayed retry per target covers that window without piling up jobs.
    await deliverQueue.add(data, {
      id: `deliver-retry-${data.targetOid}`,
      delay: leaseRetryDelayMs
    });
  }

  if (result == 'more') await deliverQueue.add(data);
});

export let scavengeDeliveriesCron = createCron(
  {
    name: 'telemetry-export/deliver/scavenge',
    cron: '* * * * *',
    redisUrl: env.service.REDIS_URL
  },
  async () => {
    let afterOid = 0n;

    while (true) {
      let rows = await db.$queryRaw<{ oid: bigint }[]>`
        SELECT t.oid
        FROM "Target" t
        JOIN "Source" s ON s.oid = t."sourceOid"
        JOIN "Destination" d ON d.oid = t."destinationOid"
        WHERE t.oid > ${afterOid}
          AND t."cursorSeq" < s."headSeq"
          AND t."isPausedDueToError" = false
          AND s.status = 'active'
          AND d.status = 'active'
          AND d."deletedAt" IS NULL
          AND (t."nextAttemptAt" IS NULL OR t."nextAttemptAt" <= now())
          AND (t."deliveryLeaseUntil" IS NULL OR t."deliveryLeaseUntil" < now())
        ORDER BY t.oid
        LIMIT ${scavengePageSize}
      `;

      await enqueueDelivery(rows.map(row => row.oid));

      if (rows.length < scavengePageSize) return;
      afterOid = rows[rows.length - 1]!.oid;
    }
  }
);

export let deliverQueueProcessor = combineQueueProcessors([
  deliverProcessor,
  scavengeDeliveriesCron
]);
