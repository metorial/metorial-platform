import { db } from '@metorial/db';
import { createQueue } from '@metorial/queue';
import {
  magicMcpEndpointMemberAccessRevokedManyQueue,
  magicMcpEndpointMemberAccessRevokedSingleQueue
} from './magicMcpEndpointMemberAccess';

// Revocations were queued per endpoint server link before endpoint members existed. These
// workers drain jobs still waiting under the old names after a deploy by forwarding them to
// the member queues; nothing enqueues here anymore.

type LegacyRevokedServerAccess =
  | { consumerGroupId: string; magicMcpServerId: string }
  | { consumerGroupId: string; consumerProfileId: string };

let legacyRevokedManyQueue = createQueue<LegacyRevokedServerAccess & { cursor?: string }>({
  name: 'mgc/lc/endpoint-server/access-revoked/many',
  workerOpts: { concurrency: 1 }
});

// The old cursor walked link ids, which mean nothing to the member scan; it restarts from the
// beginning instead, and revoking twice is a no-op.
export let legacyMagicMcpEndpointServerAccessRevokedManyQueueProcessor =
  legacyRevokedManyQueue.process(async ({ cursor: _cursor, ...revokedAccess }) => {
    await magicMcpEndpointMemberAccessRevokedManyQueue.add(revokedAccess);
  });

let legacyRevokedSingleQueue = createQueue<{
  magicMcpEndpointServerId: string;
  memberOfConsumerGroupId?: string;
}>({
  name: 'mgc/lc/endpoint-server/access-revoked/single',
  workerOpts: { concurrency: 5, limiter: { max: 10, duration: 1000 } }
});

export let legacyMagicMcpEndpointServerAccessRevokedSingleQueueProcessor =
  legacyRevokedSingleQueue.process(async data => {
    let link = await db.magicMcpEndpointServer.findUnique({
      where: { id: data.magicMcpEndpointServerId },
      select: {
        magicMcpServer: { select: { id: true } },
        magicMcpEndpoint: { select: { id: true } }
      }
    });
    if (!link) return;

    await magicMcpEndpointMemberAccessRevokedSingleQueue.add({
      magicMcpEndpointId: link.magicMcpEndpoint.id,
      revokedAccess: {
        consumerGroupId: data.memberOfConsumerGroupId ?? '',
        magicMcpServerId: link.magicMcpServer.id
      },
      memberOfConsumerGroupId: data.memberOfConsumerGroupId
    });
  });
