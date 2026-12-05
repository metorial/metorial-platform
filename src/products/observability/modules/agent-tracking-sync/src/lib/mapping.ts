import type {
  Consumer,
  ConsumerDevice,
  ConsumerGroup,
  ConsumerProfile,
  ConsumerSurface,
  InstanceConsumer,
  McpClientType,
  Organization
} from '@metorial/db';

export let consumerEntitySource = 'metorial.consumer';
export let deviceEntitySource = 'metorial.device';
export let clientEntitySource = 'metorial.client';
export let groupEntitySource = 'metorial.consumer_group';

export let syncedEntitySources = {
  user: consumerEntitySource,
  device: deviceEntitySource,
  agent: clientEntitySource,
  team: groupEntitySource
} as const;

export let archivableStatuses = ['managed', 'discovered'] as const;

export type EntityIdentifierInput = { type: string; value: string };

export let normalizeEmail = (email: string | null | undefined) => {
  let normalized = email?.trim().toLowerCase();
  if (!normalized || !normalized.includes('@')) return undefined;

  return normalized;
};

let uniqueIdentifiers = (identifiers: EntityIdentifierInput[]) => [
  ...new Map(
    identifiers.map(identifier => [`${identifier.type}:${identifier.value}`, identifier])
  ).values()
];

export let consumerEntityInput = (d: {
  organization: Pick<Organization, 'id'>;
  consumer: Pick<Consumer, 'id' | 'name' | 'email' | 'isServiceAccount'> & {
    profiles: Pick<ConsumerProfile, 'id' | 'email' | 'status'>[];
    instanceConsumers: Pick<InstanceConsumer, 'email'>[];
  };
}) => {
  let profiles = d.consumer.profiles.filter(profile => profile.status == 'active');

  // Service accounts carry generated addresses that no person or vendor feed will ever report.
  let emails = d.consumer.isServiceAccount
    ? []
    : [
        d.consumer.email,
        ...profiles.map(profile => profile.email),
        ...d.consumer.instanceConsumers.map(instanceConsumer => instanceConsumer.email)
      ]
        .map(normalizeEmail)
        .filter((email): email is string => !!email);

  return {
    organizationId: d.organization.id,
    kind: 'user',
    source: consumerEntitySource,
    ref: d.consumer.id,
    name: d.consumer.name || undefined,
    attributes: d.consumer.isServiceAccount ? { type: 'service' } : {},
    identifiers: uniqueIdentifiers([
      ...emails.map(value => ({ type: 'email', value })),
      ...profiles.map(profile => ({ type: 'profile', value: profile.id }))
    ])
  };
};

export let deviceEntityInput = (d: {
  organization: Pick<Organization, 'id'>;
  consumerDevice: Pick<
    ConsumerDevice,
    'id' | 'name' | 'os' | 'arch' | 'appVersion' | 'installationId'
  >;
}) => ({
  organizationId: d.organization.id,
  kind: 'device',
  source: deviceEntitySource,
  ref: d.consumerDevice.id,
  name: d.consumerDevice.name,
  attributes: {
    os: d.consumerDevice.os,
    arch: d.consumerDevice.arch,
    appVersion: d.consumerDevice.appVersion
  },
  identifiers: [{ type: 'install:metorial', value: d.consumerDevice.installationId }]
});

export let clientAgentEntityInput = (d: {
  organization: Pick<Organization, 'id'>;
  client: { name: string; mcpClientType: Pick<McpClientType, 'key'> };
}) => ({
  organizationId: d.organization.id,
  kind: 'agent',
  source: clientEntitySource,
  ref: d.client.mcpClientType.key,
  name: d.client.name,
  attributes: {},
  identifiers: [{ type: 'client_family', value: d.client.mcpClientType.key }]
});

// Personal groups (type user_access) are access plumbing, and default groups (the managed
// "everyone" group among them) hold every profile of their portal: neither says who is on a team.
export let teamGroupWhere = {
  status: 'active',
  type: 'default',
  isDefault: false,
  isDefaultEveryoneGroup: false,
  surface: { status: 'active' }
} as const;

export let organizationTeamGroupsWhere = (organization: Pick<Organization, 'oid'>) => ({
  ...teamGroupWhere,
  surface: { ...teamGroupWhere.surface, organizationOid: organization.oid }
});

export let isTeamGroup = (
  group: Pick<ConsumerGroup, 'status' | 'type' | 'isDefault' | 'isDefaultEveryoneGroup'> & {
    surface: Pick<ConsumerSurface, 'status'>;
  }
) =>
  group.status == teamGroupWhere.status &&
  group.type == teamGroupWhere.type &&
  !group.isDefault &&
  !group.isDefaultEveryoneGroup &&
  group.surface.status == teamGroupWhere.surface.status;

export let groupEntityInput = (d: {
  organization: Pick<Organization, 'id'>;
  consumerGroup: Pick<ConsumerGroup, 'id' | 'name'>;
}) => ({
  organizationId: d.organization.id,
  kind: 'team',
  source: groupEntitySource,
  ref: d.consumerGroup.id,
  name: d.consumerGroup.name,
  attributes: {},
  identifiers: []
});

let ssoMatchWhere = (ssoGroupIds: string[]) =>
  ssoGroupIds.length ? [{ ssoGroupIds: { hasSome: ssoGroupIds } }] : [];

// Membership is effective, as the portal resolves it: an SSO-mapped group also holds every
// profile reporting one of its SSO groups.
export let groupMembersWhere = (
  group: Pick<ConsumerGroup, 'oid' | 'surfaceOid' | 'ssoGroupIds'>
) => ({
  surfaceOid: group.surfaceOid,
  status: 'active' as const,
  OR: [{ groups: { some: { groupOid: group.oid } } }, ...ssoMatchWhere(group.ssoGroupIds)]
});

export type ProfileMembership = Pick<
  ConsumerProfile,
  'oid' | 'surfaceOid' | 'consumerOid' | 'status' | 'ssoGroupIds'
>;

export let profileTeamGroupsWhere = (d: {
  consumerProfile: ProfileMembership;
  previousConsumerProfile?: ProfileMembership;
}) => {
  let previous = d.previousConsumerProfile;
  let current = d.consumerProfile;
  let surfaceWhere = { ...teamGroupWhere, surfaceOid: current.surfaceOid };

  if (
    !previous ||
    previous.status != current.status ||
    previous.consumerOid != current.consumerOid
  ) {
    let ssoGroupIds = [...new Set([...(previous?.ssoGroupIds ?? []), ...current.ssoGroupIds])];

    return {
      ...surfaceWhere,
      OR: [{ profiles: { some: { profileOid: current.oid } } }, ...ssoMatchWhere(ssoGroupIds)]
    };
  }

  let before = new Set(previous.ssoGroupIds);
  let after = new Set(current.ssoGroupIds);
  let changed = [
    ...current.ssoGroupIds.filter(id => !before.has(id)),
    ...previous.ssoGroupIds.filter(id => !after.has(id))
  ];
  if (!changed.length) return null;

  return { ...surfaceWhere, ssoGroupIds: { hasSome: changed } };
};
