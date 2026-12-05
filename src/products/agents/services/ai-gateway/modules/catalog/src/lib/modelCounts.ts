import { createCachedFunction } from '@lowerdeck/cache';
import { db } from '@mtsrc/ai-gateway-db';
import { env } from '../env';
import { routableModelStatuses } from './status';

// Keyed by provider id. The catalog only changes when a sync applies, which clears the cache.
export let getProviderModelCounts = createCachedFunction<{}, Record<string, number>>({
  name: 'ai-gateway/provider-model-counts',
  redisUrl: env.service.REDIS_URL,
  ttlSeconds: 300,
  getHash: () => 'all',
  provider: async () => {
    let [providers, pairs] = await Promise.all([
      db.provider.findMany({ select: { oid: true, id: true } }),
      db.modelOffering.groupBy({
        by: ['providerOid', 'modelOid'],
        where: {
          removedAt: null,
          model: { removedAt: null, status: { in: routableModelStatuses } }
        }
      })
    ]);

    let idByOid = new Map(providers.map(provider => [provider.oid, provider.id]));
    let counts: Record<string, number> = {};

    for (let pair of pairs) {
      let providerId = idByOid.get(pair.providerOid);
      if (providerId && pair.modelOid !== null)
        counts[providerId] = (counts[providerId] ?? 0) + 1;
    }

    return counts;
  }
});

export let forgetProviderModelCounts = () => getProviderModelCounts.clearAndWait({});
