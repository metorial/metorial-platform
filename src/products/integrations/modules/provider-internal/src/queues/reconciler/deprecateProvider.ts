import { createBackfill } from '@lowerdeck/backfill';
import { QueueRetryError } from '@lowerdeck/queue';
import { db } from '@metorial-subspace/db';
import { env } from '../../env';
import { providerInternalService } from '../../services/provider';

let dockerProviderWhere = {
  ownerTenantOid: null,
  isDeprecated: false,
  type: {
    OR: [{ attributes: { path: ['backend'], equals: 'mcp.container' } }]
  }
};

export let deprecateDockerProviderBackfill = createBackfill({
  db,
  key: 'sub/pint/reconcile/provider/deprecate/v1',
  redisUrl: env.service.REDIS_URL,
  start: 'manual',
  item: { concurrency: 5, limiter: { max: 25, duration: 1000 } },
  scan: async ({ cursor, take }) => ({
    items: await db.provider.findMany({
      where: { ...dockerProviderWhere, id: cursor ? { gt: cursor } : undefined },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    })
  }),
  count: () => db.provider.count({ where: dockerProviderWhere }),
  remaining: () => db.provider.count({ where: dockerProviderWhere }),
  process: async item => {
    let provider = await db.provider.findFirst({
      where: { id: item.id },
      include: { type: true }
    });
    if (!provider) throw new QueueRetryError();
    if (provider.isDeprecated || provider.ownerTenantOid !== null) return 'skipped';

    let backend = provider.type.attributes.backend;
    if (backend !== 'mcp.container') return 'skipped';

    await providerInternalService.deprecateProvider({ provider });
    return 'processed';
  }
});

export let startDockerProviderDeprecation = async () => {
  await deprecateDockerProviderBackfill.start();
};
