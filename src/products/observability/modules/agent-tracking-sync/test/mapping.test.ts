import { describe, expect, it } from 'vitest';
import {
  clientAgentEntityInput,
  consumerEntityInput,
  deviceEntityInput,
  groupEntityInput,
  groupMembersWhere,
  isTeamGroup,
  normalizeEmail,
  profileTeamGroupsWhere
} from '../src/lib/mapping';

let organization = { id: 'org_1' };

let createConsumer = (overrides: Record<string, any> = {}) => ({
  id: 'con_1',
  name: 'Ada Lovelace',
  email: ' Ada@Example.com ',
  isServiceAccount: false,
  profiles: [
    { id: 'cop_1', email: 'ada@example.com', status: 'active' as const },
    { id: 'cop_2', email: 'ada.work@example.com', status: 'active' as const },
    { id: 'cop_3', email: 'old@example.com', status: 'deleted' as const }
  ],
  instanceConsumers: [{ email: 'ADA@example.com' }, { email: 'ada+alias@example.com' }],
  ...overrides
});

describe('normalizeEmail', () => {
  it('trims and lowercases', () => {
    expect(normalizeEmail('  Ada@Example.COM ')).toBe('ada@example.com');
  });

  it('drops empty and malformed values', () => {
    expect(normalizeEmail('')).toBeUndefined();
    expect(normalizeEmail('   ')).toBeUndefined();
    expect(normalizeEmail('not-an-email')).toBeUndefined();
    expect(normalizeEmail(null)).toBeUndefined();
    expect(normalizeEmail(undefined)).toBeUndefined();
  });
});

describe('consumerEntityInput', () => {
  it('maps a consumer to a managed user with every known email and active profile', () => {
    let input = consumerEntityInput({ organization, consumer: createConsumer() });

    expect(input).toEqual({
      organizationId: 'org_1',
      kind: 'user',
      source: 'metorial.consumer',
      ref: 'con_1',
      name: 'Ada Lovelace',
      attributes: {},
      identifiers: [
        { type: 'email', value: 'ada@example.com' },
        { type: 'email', value: 'ada.work@example.com' },
        { type: 'email', value: 'ada+alias@example.com' },
        { type: 'profile', value: 'cop_1' },
        { type: 'profile', value: 'cop_2' }
      ]
    });
  });

  it('leaves out deleted profiles and their emails', () => {
    let input = consumerEntityInput({ organization, consumer: createConsumer() });

    expect(input.identifiers).not.toContainEqual({ type: 'profile', value: 'cop_3' });
    expect(input.identifiers).not.toContainEqual({ type: 'email', value: 'old@example.com' });
  });

  it('marks service accounts and skips their generated emails', () => {
    let input = consumerEntityInput({
      organization,
      consumer: createConsumer({
        isServiceAccount: true,
        email: 'sa-key@900.service-accounts.metorial.net',
        profiles: [
          {
            id: 'cop_sa',
            email: 'sa-key@900.service-accounts.metorial.net',
            status: 'active'
          }
        ],
        instanceConsumers: [{ email: 'sa-key@900.service-accounts.metorial.net' }]
      })
    });

    expect(input.attributes).toEqual({ type: 'service' });
    expect(input.identifiers).toEqual([{ type: 'profile', value: 'cop_sa' }]);
  });

  it('omits an empty name', () => {
    let input = consumerEntityInput({ organization, consumer: createConsumer({ name: '' }) });

    expect(input.name).toBeUndefined();
  });
});

describe('deviceEntityInput', () => {
  it('maps a device with its installation id', () => {
    let input = deviceEntityInput({
      organization,
      consumerDevice: {
        id: 'codv_1',
        name: "Ada's MacBook Pro",
        os: 'macos',
        arch: 'aarch64',
        appVersion: '0.2.0',
        installationId: 'install-0123456789abcdef'
      }
    });

    expect(input).toEqual({
      organizationId: 'org_1',
      kind: 'device',
      source: 'metorial.device',
      ref: 'codv_1',
      name: "Ada's MacBook Pro",
      attributes: { os: 'macos', arch: 'aarch64', appVersion: '0.2.0' },
      identifiers: [{ type: 'install:metorial', value: 'install-0123456789abcdef' }]
    });
  });
});

describe('clientAgentEntityInput', () => {
  it('maps a detected client to an organization-wide agent keyed by family', () => {
    let input = clientAgentEntityInput({
      organization,
      client: { name: 'Claude Code', mcpClientType: { key: 'claude-code' } }
    });

    expect(input).toEqual({
      organizationId: 'org_1',
      kind: 'agent',
      source: 'metorial.client',
      ref: 'claude-code',
      name: 'Claude Code',
      attributes: {},
      identifiers: [{ type: 'client_family', value: 'claude-code' }]
    });
  });
});

let teamGroup = {
  status: 'active' as const,
  type: 'default' as const,
  isDefault: false,
  isDefaultEveryoneGroup: false,
  surface: { status: 'active' as const }
};

describe('isTeamGroup', () => {
  it('takes an active customer group on an active surface', () => {
    expect(isTeamGroup(teamGroup)).toBe(true);
  });

  it.each([
    ['archived', { status: 'archived' as const }],
    ['deleted', { status: 'deleted' as const }],
    ['personal', { type: 'user_access' as const }],
    ['default', { isDefault: true }],
    ['managed everyone', { isDefault: true, isDefaultEveryoneGroup: true }],
    ['on an archived surface', { surface: { status: 'archived' as const } }]
  ])('leaves out a %s group', (_, overrides) => {
    expect(isTeamGroup({ ...teamGroup, ...overrides })).toBe(false);
  });
});

describe('groupEntityInput', () => {
  it('maps a group to a team keyed by the group id, without a slug', () => {
    expect(
      groupEntityInput({ organization, consumerGroup: { id: 'cgrp_1', name: 'Platform' } })
    ).toEqual({
      organizationId: 'org_1',
      kind: 'team',
      source: 'metorial.consumer_group',
      ref: 'cgrp_1',
      name: 'Platform',
      attributes: {},
      identifiers: []
    });
  });
});

describe('groupMembersWhere', () => {
  let group = { oid: 3n, surfaceOid: 4n, ssoGroupIds: [] as string[] };

  it('takes assigned profiles of a plain group', () => {
    expect(groupMembersWhere(group)).toEqual({
      surfaceOid: 4n,
      status: 'active',
      OR: [{ groups: { some: { groupOid: 3n } } }]
    });
  });

  it('adds profiles reporting one of the SSO groups the group maps', () => {
    expect(groupMembersWhere({ ...group, ssoGroupIds: ['sso_a', 'sso_b'] }).OR).toEqual([
      { groups: { some: { groupOid: 3n } } },
      { ssoGroupIds: { hasSome: ['sso_a', 'sso_b'] } }
    ]);
  });
});

describe('profileTeamGroupsWhere', () => {
  let profile = {
    oid: 7n,
    surfaceOid: 4n,
    consumerOid: 9n,
    status: 'active' as const,
    ssoGroupIds: ['sso_a']
  };

  let surfaceWhere = {
    status: 'active',
    type: 'default',
    isDefault: false,
    isDefaultEveryoneGroup: false,
    surface: { status: 'active' },
    surfaceOid: 4n
  };

  it('takes every group a new profile can be in', () => {
    expect(profileTeamGroupsWhere({ consumerProfile: profile })).toEqual({
      ...surfaceWhere,
      OR: [{ profiles: { some: { profileOid: 7n } } }, { ssoGroupIds: { hasSome: ['sso_a'] } }]
    });
  });

  it('takes every group of the profile when it moves to another consumer', () => {
    expect(
      profileTeamGroupsWhere({
        consumerProfile: { ...profile, consumerOid: 10n },
        previousConsumerProfile: profile
      })
    ).toMatchObject({
      OR: expect.arrayContaining([{ profiles: { some: { profileOid: 7n } } }])
    });
  });

  it('takes every group, old and new SSO groups included, when the status changes', () => {
    let where = profileTeamGroupsWhere({
      consumerProfile: { ...profile, status: 'deleted' },
      previousConsumerProfile: { ...profile, ssoGroupIds: ['sso_b'] }
    });

    expect(where).toMatchObject({
      OR: expect.arrayContaining([{ ssoGroupIds: { hasSome: ['sso_b', 'sso_a'] } }])
    });
  });

  it('takes only the groups of SSO groups that were added or dropped', () => {
    expect(
      profileTeamGroupsWhere({
        consumerProfile: { ...profile, ssoGroupIds: ['sso_a', 'sso_c'] },
        previousConsumerProfile: { ...profile, ssoGroupIds: ['sso_a', 'sso_b'] }
      })
    ).toEqual({ ...surfaceWhere, ssoGroupIds: { hasSome: ['sso_c', 'sso_b'] } });
  });

  it('takes nothing when the membership inputs did not change', () => {
    expect(
      profileTeamGroupsWhere({ consumerProfile: profile, previousConsumerProfile: profile })
    ).toBeNull();
  });
});
