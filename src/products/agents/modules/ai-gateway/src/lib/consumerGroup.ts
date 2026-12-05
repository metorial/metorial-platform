import { db, type ConsumerGroup, type Prisma } from '@metorial/db';
import { toGatewayConsumer } from './consumer';

let pageSize = 500;
let maxMembers = 10_000;

// Personal groups stand for one person and are assigned as that consumer. Default groups contain
// everyone on the surface, which is what the global rules are for.
export let isMirrorableGroup = (
  group: Pick<ConsumerGroup, 'type' | 'status' | 'isDefault' | 'isDefaultEveryoneGroup'>
) =>
  group.status == 'active' &&
  group.type != 'user_access' &&
  !group.isDefault &&
  !group.isDefaultEveryoneGroup;

// Matches the platform's own membership rule: a manual or SSO membership row, or an SSO group id
// on the profile that the group maps.
let memberWhere = (
  group: Pick<ConsumerGroup, 'oid' | 'surfaceOid' | 'ssoGroupIds'>
): Prisma.ConsumerProfileWhereInput => ({
  surfaceOid: group.surfaceOid,
  status: 'active',
  OR: [
    { groups: { some: { groupOid: group.oid } } },
    ...(group.ssoGroupIds.length ? [{ ssoGroupIds: { hasSome: group.ssoGroupIds } }] : [])
  ]
});

export let listGroupMembers = async (
  group: Pick<ConsumerGroup, 'oid' | 'surfaceOid' | 'ssoGroupIds'> & {
    surface: { instanceOid: bigint };
  }
) => {
  let consumerOids = new Set<bigint>();

  for (let cursor: bigint | undefined; consumerOids.size < maxMembers;) {
    let profiles = await db.consumerProfile.findMany({
      where: { ...memberWhere(group), oid: cursor ? { gt: cursor } : undefined },
      orderBy: { oid: 'asc' },
      take: pageSize,
      select: { oid: true, consumerOid: true }
    });
    profiles.forEach(profile => consumerOids.add(profile.consumerOid));

    if (profiles.length < pageSize) break;
    cursor = profiles[profiles.length - 1]!.oid;
  }

  let instanceConsumers = await db.instanceConsumer.findMany({
    where: {
      instanceOid: group.surface.instanceOid,
      consumerOid: { in: [...consumerOids].slice(0, maxMembers) }
    },
    include: { consumer: { select: { id: true } } }
  });

  return instanceConsumers.map(toGatewayConsumer);
};

// A consumer can have a profile on several surfaces of an instance, each with its own groups.
export let listGroupIdsOfInstanceConsumer = async (instanceConsumer: {
  instanceOid: bigint;
  consumerOid: bigint;
}) => {
  let profiles = await db.consumerProfile.findMany({
    where: {
      instanceOid: instanceConsumer.instanceOid,
      consumerOid: instanceConsumer.consumerOid,
      status: 'active'
    },
    select: {
      surfaceOid: true,
      ssoGroupIds: true,
      groups: { select: { groupOid: true } }
    }
  });
  if (!profiles.length) return [];

  let groups = await db.consumerGroup.findMany({
    where: {
      surfaceOid: { in: profiles.map(profile => profile.surfaceOid) },
      status: 'active',
      type: { not: 'user_access' },
      isDefault: false,
      isDefaultEveryoneGroup: false
    },
    select: { oid: true, id: true, surfaceOid: true, ssoGroupIds: true }
  });

  return groups
    .filter(group =>
      profiles.some(
        profile =>
          profile.surfaceOid == group.surfaceOid &&
          (profile.groups.some(membership => membership.groupOid == group.oid) ||
            group.ssoGroupIds.some(ssoGroupId => profile.ssoGroupIds.includes(ssoGroupId)))
      )
    )
    .map(group => group.id);
};
