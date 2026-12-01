import { createBackfill } from '@lowerdeck/backfill';
import { integrationInstanceService } from '@metorial-subspace/module-integration';
import { getConfig } from '@metorial/config';
import { db } from '@metorial/db';
import { combineQueueProcessors } from '@metorial/queue';
import { getConsumerOwnerForProfile, getConsumerOwnerForServer } from '../../lib/backing';
import { resolveOwnerActorOid } from '../../lib/ownerActor';

let serverWhere = { ownerActorOid: null, status: 'active' as const };
let endpointWhere = { ownerActorOid: null, consumerProfileOid: { not: null } };

// Rows whose owner can't be resolved stay unset, so there is no remaining() check:
// it would never reach zero.
export let magicMcpServerOwnerActorBackfill = createBackfill({
  db,
  key: 'magic/server/ownerActor/v1',
  redisUrl: getConfig().redisUrl,
  scan: async ({ cursor, take }) => ({
    items: await db.magicMcpServer.findMany({
      where: { ...serverWhere, id: cursor ? { gt: cursor } : undefined },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    })
  }),
  count: () => db.magicMcpServer.count({ where: serverWhere }),
  process: async item => {
    let server = await db.magicMcpServer.findUnique({
      where: { id: item.id },
      include: { instance: true }
    });
    if (!server || server.ownerActorOid) return 'skipped';

    let consumerOwner = await getConsumerOwnerForServer({
      instance: server.instance,
      server
    });
    let ownerActorOid = await resolveOwnerActorOid(consumerOwner);

    if (!ownerActorOid && server.subspaceIntegrationInstanceId) {
      let integrationInstance = await integrationInstanceService
        .getIntegrationInstanceById({
          instance: server.instance,
          integrationInstanceId: server.subspaceIntegrationInstanceId
        })
        .catch(() => null);

      ownerActorOid = await resolveOwnerActorOid({
        identityActorId: integrationInstance?.identityActor?.id
      });
    }

    if (!ownerActorOid) return 'skipped';

    await db.magicMcpServer.updateMany({
      where: { oid: server.oid, ownerActorOid: null },
      data: { ownerActorOid }
    });
  }
});

export let magicMcpEndpointOwnerActorBackfill = createBackfill({
  db,
  key: 'magic/endpoint/ownerActor/v1',
  redisUrl: getConfig().redisUrl,
  scan: async ({ cursor, take }) => ({
    items: await db.magicMcpEndpoint.findMany({
      where: { ...endpointWhere, id: cursor ? { gt: cursor } : undefined },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    })
  }),
  count: () => db.magicMcpEndpoint.count({ where: endpointWhere }),
  process: async item => {
    let endpoint = await db.magicMcpEndpoint.findUnique({
      where: { id: item.id },
      include: { instance: true }
    });
    if (!endpoint || endpoint.ownerActorOid) return 'skipped';

    let ownerActorOid = await resolveOwnerActorOid(
      await getConsumerOwnerForProfile({
        instance: endpoint.instance,
        consumerProfileOid: endpoint.consumerProfileOid
      })
    );
    if (!ownerActorOid) return 'skipped';

    await db.magicMcpEndpoint.updateMany({
      where: { oid: endpoint.oid, ownerActorOid: null },
      data: { ownerActorOid }
    });
  }
});

export let magicOwnerActorQueueProcessor = combineQueueProcessors([
  magicMcpServerOwnerActorBackfill.processor,
  magicMcpEndpointOwnerActorBackfill.processor
]);
