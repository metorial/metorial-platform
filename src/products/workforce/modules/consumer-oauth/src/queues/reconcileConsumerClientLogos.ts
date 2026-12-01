import { createBackfill, createBackfillWatchdog } from '@lowerdeck/backfill';
import { getConfig } from '@metorial/config';
import { db } from '@metorial/db';
import { webDiscoveryService } from '@metorial/module-web';
import { combineQueueProcessors, createQueue } from '@metorial/queue';
import { getConsumerClientLogoDiscoveryUrl } from '../lib/logoDiscoveryUrl';

let LOGO_POLL_MAX_ATTEMPTS = 12;
let LOGO_POLL_BASE_DELAY_MS = 5_000;
let LOGO_POLL_MAX_DELAY_MS = 60_000;

export let reconcileConsumerClientLogoQueue = createQueue<{ consumerClientId: string }>({
  name: 'coauth/client/logo/reconcile/single',
  workerOpts: { concurrency: 5, limiter: { max: 5, duration: 1000 } }
});

let reconcileConsumerClientLogo = async (consumerClientId: string) => {
  let consumerClient = await db.consumerClient.findUnique({
    where: { id: consumerClientId }
  });
  if (!consumerClient || consumerClient.logoReconciledAt || consumerClient.logoUri) {
    return 'skipped' as const;
  }

  let discoveryUrl = getConsumerClientLogoDiscoveryUrl(consumerClient);

  if (discoveryUrl) {
    let discovery = await webDiscoveryService.discover({ url: discoveryUrl });

    await applyDiscoveredConsumerClientLogoQueue.add(
      { consumerClientId: consumerClient.id, discoveryId: discovery.id, attempt: 0 },
      { id: `${consumerClient.id}_${discovery.id}_0` }
    );
  }

  await db.consumerClient.updateMany({
    where: { oid: consumerClient.oid, logoReconciledAt: null },
    data: { logoReconciledAt: new Date() }
  });
};

export let reconcileConsumerClientLogoQueueProcessor =
  reconcileConsumerClientLogoQueue.process(async data => {
    await reconcileConsumerClientLogo(data.consumerClientId);
  });

let logoReconcileWhere = { logoReconciledAt: null, logoUri: null };

export let consumerClientLogoBackfill = createBackfill({
  db,
  key: 'coauth/client/logo/reconcile/v1',
  redisUrl: getConfig().redisUrl,
  item: { concurrency: 5, limiter: { max: 5, duration: 1000 } },
  scan: async ({ cursor, take }) => ({
    items: await db.consumerClient.findMany({
      where: { ...logoReconcileWhere, id: cursor ? { gt: cursor } : undefined },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    })
  }),
  count: () => db.consumerClient.count({ where: logoReconcileWhere }),
  remaining: () => db.consumerClient.count({ where: logoReconcileWhere }),
  process: item => reconcileConsumerClientLogo(item.id)
});

let consumerClientLogoBackfillWatchdog = createBackfillWatchdog({
  name: 'coauth/backfill/watchdog',
  redisUrl: getConfig().redisUrl,
  backfills: [consumerClientLogoBackfill]
});

export let applyDiscoveredConsumerClientLogoQueue = createQueue<{
  consumerClientId: string;
  discoveryId: string;
  attempt: number;
}>({
  name: 'coauth/client/logo/reconcile/apply',
  workerOpts: { concurrency: 5, limiter: { max: 10, duration: 1000 } }
});

export let applyDiscoveredConsumerClientLogoQueueProcessor =
  applyDiscoveredConsumerClientLogoQueue.process(async data => {
    let discovery = await webDiscoveryService.getWebDiscoveryById({
      webDiscoveryId: data.discoveryId
    });

    if (discovery.status === 'failed') return;

    if (discovery.status !== 'succeeded') {
      let nextAttempt = data.attempt + 1;
      if (nextAttempt >= LOGO_POLL_MAX_ATTEMPTS) return;

      await applyDiscoveredConsumerClientLogoQueue.add(
        { ...data, attempt: nextAttempt },
        {
          id: `${data.consumerClientId}_${data.discoveryId}_${nextAttempt}`,
          delay: Math.min(LOGO_POLL_BASE_DELAY_MS * 2 ** data.attempt, LOGO_POLL_MAX_DELAY_MS)
        }
      );
      return;
    }

    if (discovery.image?.type !== 'url') return;

    await db.consumerClient.updateMany({
      where: { id: data.consumerClientId, logoUri: null },
      data: { logoUri: discovery.image.url }
    });
  });

export let reconcileConsumerClientLogosProcessors = combineQueueProcessors([
  reconcileConsumerClientLogoQueueProcessor,
  consumerClientLogoBackfill.processor,
  consumerClientLogoBackfillWatchdog,
  applyDiscoveredConsumerClientLogoQueueProcessor
]);
