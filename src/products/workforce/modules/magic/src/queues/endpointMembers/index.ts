import { createBackfill } from '@lowerdeck/backfill';
import { getConfig } from '@metorial/config';
import { db, withTransaction } from '@metorial/db';
import { combineQueueProcessors } from '@metorial/queue';
import {
  doMembersMatchServerLinks,
  migrateEndpointServersToMembers
} from '../../lib/endpointMembers';
import { enqueueEndpointResync } from '../lifecycle/magicMcpEndpointResync';

let pendingMembersWhere = { servers: { some: {} }, members: { none: {} } };

// Started per region from the admin backfill list. Converting copies each endpoint's server links
// into members with the links' ids, so the endpoint routes to exactly the same servers and its
// backing stays as it was; endpoints where that doesn't hold fail and keep their links.
export let magicMcpEndpointMembersBackfill = createBackfill({
  db,
  key: 'magic/endpoint/members/v1',
  redisUrl: getConfig().redisUrl,
  start: 'manual',
  item: { concurrency: 5, limiter: { max: 20, duration: 1000 } },
  scan: async ({ cursor, take }) => ({
    items: await db.magicMcpEndpoint.findMany({
      where: { ...pendingMembersWhere, id: cursor ? { gt: cursor } : undefined },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    })
  }),
  remaining: () => db.magicMcpEndpoint.count({ where: pendingMembersWhere }),
  process: async item => {
    let endpoint = await db.magicMcpEndpoint.findUnique({
      where: { id: item.id },
      select: { oid: true, id: true, status: true, hasSubspaceBacking: true }
    });
    if (!endpoint) return 'skipped';

    // A mismatch rolls the copy back, so the endpoint keeps routing through its links.
    let migrated = await withTransaction(async db => {
      let count = await migrateEndpointServersToMembers({ magicMcpEndpointOid: endpoint.oid });
      if (!count) return 0;

      let routing = await db.magicMcpEndpoint.findUniqueOrThrow({
        where: { oid: endpoint.oid },
        select: {
          members: { include: { magicMcpServer: { select: { oid: true } } } },
          servers: { include: { magicMcpServer: { select: { oid: true } } } }
        }
      });
      if (!doMembersMatchServerLinks(routing)) {
        throw new Error(`Endpoint ${endpoint.id} members do not match its server links`);
      }

      return count;
    });
    if (!migrated) return 'skipped';

    if (endpoint.status === 'active' && endpoint.hasSubspaceBacking) {
      await enqueueEndpointResync({ magicMcpEndpointIds: [endpoint.id] });
    }

    return 'processed';
  }
});

export let magicEndpointMembersQueueProcessor = combineQueueProcessors([
  magicMcpEndpointMembersBackfill.processor
]);
