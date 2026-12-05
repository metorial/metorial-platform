import { createBackfill } from '@lowerdeck/backfill';
import { getConfig } from '@metorial/config';
import { db } from '@metorial/db';
import { QueueRetryError } from '@metorial/queue';
import { authBootstrapService } from '../services/authBootstrap';

let pendingWhere = { status: 'active', authVersion: 'v1' } as const;

export let reconcileAuthVersionBackfill = createBackfill({
  db,
  key: 'org/auth-version/v1',
  redisUrl: getConfig().redisUrl,

  scan: async ({ cursor, take }) => ({
    items: await db.organization.findMany({
      where: { ...pendingWhere, id: cursor ? { gt: cursor } : undefined },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    })
  }),

  remaining: () => db.organization.count({ where: pendingWhere }),

  item: { concurrency: 5, limiter: { max: 1, duration: 1000 } },

  process: async item => {
    let organization = await db.organization.findUnique({ where: { id: item.id } });
    if (!organization) throw new QueueRetryError();

    await authBootstrapService.ensureOrganizationAuthVersionV2({ organization });
  }
});

export let reconcileAuthVersionProcessors = reconcileAuthVersionBackfill.processor;
