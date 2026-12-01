import { createBackfill } from '@lowerdeck/backfill';
import { getConfig } from '@metorial/config';
import { db } from '@metorial/db';

let pendingWhere = {
  OR: [
    { type: 'skill_marketplace' as const, accessLevel: null },
    { type: { not: 'skill_marketplace' as const }, accessLevel: { not: null } }
  ]
};

export let consumerAccessLevelBackfill = createBackfill({
  db,
  key: 'cons/accessLevel/v1',
  redisUrl: getConfig().redisUrl,
  scan: async ({ cursor, take }) => ({
    items: await db.consumerAccess.findMany({
      where: { ...pendingWhere, id: cursor ? { gt: cursor } : undefined },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    })
  }),
  count: () => db.consumerAccess.count({ where: pendingWhere }),
  remaining: () => db.consumerAccess.count({ where: pendingWhere }),
  process: async item => {
    let marketplace = await db.consumerAccess.updateMany({
      where: { id: item.id, type: 'skill_marketplace', accessLevel: null },
      data: { accessLevel: 'read' }
    });

    let other = await db.consumerAccess.updateMany({
      where: { id: item.id, type: { not: 'skill_marketplace' }, accessLevel: { not: null } },
      data: { accessLevel: null }
    });

    return marketplace.count + other.count ? 'processed' : 'skipped';
  }
});
