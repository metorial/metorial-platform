import { isServiceError } from '@lowerdeck/error';
import { LockAcquisitionError } from '@lowerdeck/lock';
import { db, Prisma } from '@metorial/db';
import { createQueue, QueueRetryError } from '@metorial/queue';
import { ensureMagicMcpEndpointBacking } from '../../lib/backing';
import { endpointHasServerMemberWhere } from '../../lib/endpointMembers';
import { isIntegrationInstanceUnavailableError } from '../../lib/integrationInstanceUnavailable';

let pageSize = 500;

let resyncableEndpointWhere = {
  status: 'active',
  OR: [{ consumerProfileOid: null }, { consumerProfile: { status: 'active' } }]
} satisfies Prisma.MagicMcpEndpointWhereInput;

type EndpointResyncTarget = {
  magicMcpServerOids?: string[];
  connectionAccountOids?: string[];
};

let getEndpointResyncWhere = (d: EndpointResyncTarget): Prisma.MagicMcpEndpointWhereInput => {
  let OR: Prisma.MagicMcpEndpointWhereInput[] = [];

  if (d.magicMcpServerOids?.length) {
    OR.push(
      endpointHasServerMemberWhere({
        oid: { in: d.magicMcpServerOids.map(oid => BigInt(oid)) }
      })
    );
  }

  if (d.connectionAccountOids?.length) {
    OR.push({
      members: {
        some: { connectionAccountOid: { in: d.connectionAccountOids.map(oid => BigInt(oid)) } }
      }
    });
  }

  return { OR };
};

export let magicMcpEndpointResyncManyQueue = createQueue<
  EndpointResyncTarget & { magicMcpEndpointIds?: string[]; cursor?: string }
>({
  name: 'mgc/lc/endpoint/resync/many',
  workerOpts: { concurrency: 1 }
});

export let magicMcpEndpointResyncSingleQueue = createQueue<{ magicMcpEndpointId: string }>({
  name: 'mgc/lc/endpoint/resync/single',
  workerOpts: { concurrency: 5, limiter: { max: 10, duration: 1000 } }
});

export let enqueueEndpointResyncForMembers = async (d: {
  magicMcpServerOids?: bigint[];
  connectionAccountOids?: bigint[];
}) => {
  if (!d.magicMcpServerOids?.length && !d.connectionAccountOids?.length) return;

  await magicMcpEndpointResyncManyQueue.add({
    magicMcpServerOids: d.magicMcpServerOids?.map(oid => oid.toString()),
    connectionAccountOids: d.connectionAccountOids?.map(oid => oid.toString())
  });
};

export let enqueueEndpointResync = async (d: { magicMcpEndpointIds: string[] }) => {
  if (!d.magicMcpEndpointIds.length) return;

  await magicMcpEndpointResyncSingleQueue.addMany(
    d.magicMcpEndpointIds.map(magicMcpEndpointId => ({ magicMcpEndpointId }))
  );
};

export let magicMcpEndpointResyncManyQueueProcessor = magicMcpEndpointResyncManyQueue.process(
  async data => {
    if (data.magicMcpEndpointIds?.length) {
      await enqueueEndpointResync({ magicMcpEndpointIds: data.magicMcpEndpointIds });
      return;
    }

    let where = getEndpointResyncWhere(data);
    if (!where.OR?.length) return;

    let endpoints = await db.magicMcpEndpoint.findMany({
      where: {
        ...resyncableEndpointWhere,
        AND: where,
        id: data.cursor ? { gt: data.cursor } : undefined
      },
      orderBy: { id: 'asc' },
      take: pageSize,
      select: { id: true }
    });
    if (!endpoints.length) return;

    await enqueueEndpointResync({
      magicMcpEndpointIds: endpoints.map(endpoint => endpoint.id)
    });

    if (endpoints.length == pageSize) {
      await magicMcpEndpointResyncManyQueue.add(
        { ...data, cursor: endpoints[endpoints.length - 1]!.id },
        { delay: 1000 }
      );
    }
  }
);

export let magicMcpEndpointResyncSingleQueueProcessor =
  magicMcpEndpointResyncSingleQueue.process(async data => {
    let endpoint = await db.magicMcpEndpoint.findUnique({
      where: { id: data.magicMcpEndpointId, ...resyncableEndpointWhere },
      include: { instance: true }
    });
    if (!endpoint) return;

    try {
      await ensureMagicMcpEndpointBacking({
        instance: endpoint.instance,
        endpoint,
        isReconciliation: true
      });
    } catch (error) {
      // Another worker is upserting the same backing; a quiet retry lets it finish first.
      if (error instanceof LockAcquisitionError) throw new QueueRetryError();
      // A member whose integration instance was removed needs a reconnect, not a retry.
      if (isIntegrationInstanceUnavailableError(error)) return;

      if (isServiceError(error) && error.data.code === 'not_found') {
        let entity = error.data.entity;
        if (entity === 'identity.actor' || entity === 'identity') {
          console.warn(
            '[Magic MCP] Skipping endpoint resync because its identity is unavailable',
            {
              magicMcpEndpointId: endpoint.id,
              entity
            }
          );
          return;
        }
      }

      throw error;
    }
  });
