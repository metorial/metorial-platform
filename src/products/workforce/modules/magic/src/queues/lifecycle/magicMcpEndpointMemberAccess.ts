import { createSystemAuditScope } from '@metorial/audit-scope';
import {
  consumerSessionInclude,
  getConsumerAccessContextForConsumerProfile
} from '@metorial/consumer-auth';
import {
  addAfterTransactionHook,
  db,
  type MagicMcpEndpointMember,
  Prisma
} from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import {
  consumerMagicMcpReadRoles,
  consumerMagicMcpWriteRoles,
  consumerProviderTemplateReadRoles
} from '@metorial/module-access';
import { createQueue } from '@metorial/queue';
import {
  endpointHasServerMemberWhere,
  migrateEndpointServersToMembers
} from '../../lib/endpointMembers';
import { magicMcpEndpointService } from '../../services/magicMcpEndpoint';
import { magicMcpEndpointUpdatedQueue } from './magicMcpEndpoint';

let pageSize = 500;

type RevokedMagicMcpMemberAccess =
  | { consumerGroupId: string; magicMcpServerId: string }
  | { consumerGroupId: string; providerTemplateId: string }
  | { consumerGroupId: string; consumerProfileId: string };

let getRevokedMemberWhere = (
  data: RevokedMagicMcpMemberAccess
): Prisma.MagicMcpEndpointMemberWhereInput => {
  if ('magicMcpServerId' in data) {
    return { type: 'magic_mcp_server', magicMcpServer: { id: data.magicMcpServerId } };
  }

  if ('providerTemplateId' in data) {
    return {
      type: 'connection_account',
      connectionAccount: { connection: { providerTemplate: { id: data.providerTemplateId } } }
    };
  }

  let byGroup = { some: { consumerGroup: { id: data.consumerGroupId } } };

  return {
    OR: [
      { type: 'magic_mcp_server', magicMcpServer: { consumerAccesses: byGroup } },
      {
        type: 'connection_account',
        connectionAccount: { connection: { providerTemplate: { consumerAccesses: byGroup } } }
      }
    ]
  };
};

let getRevokedEndpointWhere = (
  data: RevokedMagicMcpMemberAccess
): Prisma.MagicMcpEndpointWhereInput => {
  let accountMembers = { members: { some: getRevokedMemberWhere(data) } };
  if ('providerTemplateId' in data) return accountMembers;

  let serverWhere: Prisma.MagicMcpServerWhereInput =
    'magicMcpServerId' in data
      ? { id: data.magicMcpServerId }
      : { consumerAccesses: { some: { consumerGroup: { id: data.consumerGroupId } } } };

  return { OR: [endpointHasServerMemberWhere(serverWhere), accountMembers] };
};

let canConsumerUseServer = async (d: { magicMcpServerOid: bigint; accessTags: bigint[] }) => {
  let server = await db.magicMcpServer.findFirst({
    where: {
      oid: d.magicMcpServerOid,
      accessTagEntities: {
        some: {
          accessTagOid: { in: d.accessTags },
          accessTagPolicy: {
            roles: {
              hasSome: [...consumerMagicMcpReadRoles, ...consumerMagicMcpWriteRoles]
            }
          }
        }
      }
    },
    select: { oid: true }
  });

  return !!server;
};

let canConsumerUseAccount = async (d: {
  connectionAccountOid: bigint;
  consumerProfileOid?: bigint | null;
  accessTags: bigint[];
}) => {
  let account = await db.consumerConnectionAccount.findFirst({
    where: {
      oid: d.connectionAccountOid,
      status: { not: 'archived' },
      connection: {
        status: 'active',
        ...(d.consumerProfileOid ? { consumerProfileOid: d.consumerProfileOid } : {}),
        providerTemplate: {
          status: 'active',
          accessTagEntities: {
            some: {
              accessTagOid: { in: d.accessTags },
              accessTagPolicy: { roles: { hasSome: [...consumerProviderTemplateReadRoles] } }
            }
          }
        }
      }
    },
    select: { oid: true }
  });

  return !!account;
};

export let canConsumerUseMember = async (d: {
  member: Pick<MagicMcpEndpointMember, 'type' | 'magicMcpServerOid' | 'connectionAccountOid'>;
  consumerProfileOid?: bigint | null;
  accessTags: bigint[];
}) => {
  if (d.member.type === 'connection_account') {
    if (!d.member.connectionAccountOid || !d.accessTags.length) return false;

    return await canConsumerUseAccount({
      connectionAccountOid: d.member.connectionAccountOid,
      consumerProfileOid: d.consumerProfileOid,
      accessTags: d.accessTags
    });
  }

  if (!d.member.magicMcpServerOid) return true;
  if (!d.accessTags.length) return false;

  return await canConsumerUseServer({
    magicMcpServerOid: d.member.magicMcpServerOid,
    accessTags: d.accessTags
  });
};

export let magicMcpEndpointMemberAccessRevokedManyQueue = createQueue<
  RevokedMagicMcpMemberAccess & { cursor?: string }
>({
  name: 'mgc/lc/endpoint-member/access-revoked/many',
  workerOpts: { concurrency: 1 }
});

export let magicMcpEndpointMemberAccessRevokedManyQueueProcessor =
  magicMcpEndpointMemberAccessRevokedManyQueue.process(async data => {
    let removedProfile =
      'consumerProfileId' in data
        ? await db.consumerProfile.findUnique({
            where: { id: data.consumerProfileId },
            select: { consumerOid: true, instanceOid: true }
          })
        : null;
    if ('consumerProfileId' in data && !removedProfile) return;

    let endpoints = await db.magicMcpEndpoint.findMany({
      where: {
        id: data.cursor ? { gt: data.cursor } : undefined,
        status: 'active',
        consumerProfile: removedProfile
          ? {
              consumerOid: removedProfile.consumerOid,
              instanceOid: removedProfile.instanceOid
            }
          : { isNot: null },
        ...getRevokedEndpointWhere(data)
      },
      orderBy: { id: 'asc' },
      take: pageSize,
      select: { id: true }
    });
    if (!endpoints.length) return;

    await magicMcpEndpointMemberAccessRevokedSingleQueue.addMany(
      endpoints.map(endpoint => ({
        magicMcpEndpointId: endpoint.id,
        revokedAccess: data,
        memberOfConsumerGroupId: removedProfile ? undefined : data.consumerGroupId
      }))
    );

    if (endpoints.length == pageSize) {
      await magicMcpEndpointMemberAccessRevokedManyQueue.add(
        { ...data, cursor: endpoints[endpoints.length - 1]!.id },
        { delay: 1000 }
      );
    }
  });

export let magicMcpEndpointMemberAccessRevokedSingleQueue = createQueue<{
  magicMcpEndpointId: string;
  revokedAccess: RevokedMagicMcpMemberAccess;
  memberOfConsumerGroupId?: string;
}>({
  name: 'mgc/lc/endpoint-member/access-revoked/single',
  workerOpts: { concurrency: 5, limiter: { max: 10, duration: 1000 } }
});

export let magicMcpEndpointMemberAccessRevokedSingleQueueProcessor =
  magicMcpEndpointMemberAccessRevokedSingleQueue.process(async data => {
    let endpoint = await db.magicMcpEndpoint.findUnique({
      where: { id: data.magicMcpEndpointId },
      include: {
        consumerProfile: { include: consumerSessionInclude.consumerProfile.include }
      }
    });
    let profile = endpoint?.consumerProfile;
    if (!endpoint || !profile || endpoint.status != 'active') return;

    let access = await getConsumerAccessContextForConsumerProfile({ profile });

    if (data.memberOfConsumerGroupId) {
      // An archived group no longer shows up in the profile's effective groups, but its
      // membership rows and SSO mapping are still there.
      let isMember =
        access.consumerGroups.some(group => group.id == data.memberOfConsumerGroupId) ||
        !!(await db.consumerGroup.findFirst({
          where: {
            id: data.memberOfConsumerGroupId,
            status: { not: 'active' },
            surfaceOid: profile.surfaceOid,
            OR: [
              { isDefault: true },
              { profiles: { some: { profileOid: profile.oid } } },
              ...(profile.ssoGroupIds.length
                ? [{ ssoGroupIds: { hasSome: profile.ssoGroupIds } }]
                : [])
            ]
          },
          select: { oid: true }
        }));
      if (!isMember) return;
    }

    await migrateEndpointServersToMembers({ magicMcpEndpointOid: endpoint.oid });

    let members = await db.magicMcpEndpointMember.findMany({
      where: {
        magicMcpEndpointOid: endpoint.oid,
        ...getRevokedMemberWhere(data.revokedAccess)
      },
      select: { id: true, type: true, magicMcpServerOid: true, connectionAccountOid: true }
    });

    let revokedMemberIds: string[] = [];
    for (let member of members) {
      let canUse = await canConsumerUseMember({
        member,
        consumerProfileOid: endpoint.consumerProfileOid,
        accessTags: access.accessTags
      });
      if (canUse) continue;
      revokedMemberIds.push(member.id);
    }
    if (!revokedMemberIds.length) return;

    try {
      await magicMcpEndpointService.removeMembers({
        endpoint,
        magicMcpEndpointMemberIds: revokedMemberIds,
        auditScope: createSystemAuditScope({
          organization: { oid: profile.organizationOid },
          instance: { oid: endpoint.instanceOid },
          job: 'magic_mcp_endpoint_access_revocation'
        })
      });
    } catch (error) {
      // The members may already be gone while the endpoint backing still lists them.
      await magicMcpEndpointUpdatedQueue.add({ magicMcpEndpointId: endpoint.id });

      throw error;
    }
  });

Fabric.listen('consumer.access.deleted:after', async ({ consumerAccess }) => {
  let revokedAccess: RevokedMagicMcpMemberAccess | null = consumerAccess.magicMcpServer
    ? {
        consumerGroupId: consumerAccess.consumerGroup.id,
        magicMcpServerId: consumerAccess.magicMcpServer.id
      }
    : consumerAccess.providerTemplate
      ? {
          consumerGroupId: consumerAccess.consumerGroup.id,
          providerTemplateId: consumerAccess.providerTemplate.id
        }
      : null;
  if (!revokedAccess) return;

  await addAfterTransactionHook(() =>
    magicMcpEndpointMemberAccessRevokedManyQueue.add(revokedAccess)
  );
});

Fabric.listen(
  'consumer.profile.group.removed:after',
  async ({ consumerProfile, consumerGroup }) => {
    await addAfterTransactionHook(() =>
      magicMcpEndpointMemberAccessRevokedManyQueue.add({
        consumerGroupId: consumerGroup.id,
        consumerProfileId: consumerProfile.id
      })
    );
  }
);
