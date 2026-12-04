import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/links', async () => (await import('./_mocks')).linksModule);

vi.mock('../src/lib/settings', async importOriginal =>
  (await import('./_mocks')).settingsModule(importOriginal)
);

vi.mock('@metorial/queue', async () => (await import('./_mocks')).queueModule);

vi.mock('@metorial/db', () => ({
  db: {
    consumer: { findUnique: vi.fn(), findUniqueOrThrow: vi.fn() },
    consumerDevice: { findUnique: vi.fn() },
    consumerGroup: { findUnique: vi.fn() },
    consumerProfile: { findMany: vi.fn() }
  }
}));

vi.mock('../src/lib/client', async () => (await import('./_mocks')).clientModule);

vi.mock('../src/lib/flag', async () => (await import('./_mocks')).flagModule);

vi.mock(
  '@metorial/module-consumer-core',
  async () => (await import('./_mocks')).consumerCoreModule
);

import { db } from '@metorial/db';
import {
  backfillSyncEntityQueue,
  syncEntityQueue,
  syncEntityQueueProcessor
} from '../src/queues/syncEntity';
import { notFoundError, ServiceError } from '@lowerdeck/error';
import { links, mocks, resetMocks, staleCutoff } from './_mocks';

mocks.agentTracking = {
  organization: { upsert: vi.fn(async () => ({ id: 'org_1' })) },
  entity: { upsert: vi.fn(), getByRef: vi.fn(), archive: vi.fn() },
  link: { upsert: vi.fn(), replaceSet: vi.fn() }
};

let run = (data: { type: 'consumer' | 'device' | 'group'; id: string }) =>
  (syncEntityQueueProcessor as any).processors[0].handler(data);

describe('agent-tracking/sync/entity queues', () => {
  it('drains backfills on their own queue and limiter with the same handler', () => {
    let [live, backfill] = (syncEntityQueueProcessor as any).processors;

    expect((syncEntityQueue as any).name).toBe('agent-tracking/sync/entity');
    expect((backfillSyncEntityQueue as any).name).toBe('agent-tracking/sync/entity/backfill');
    expect((syncEntityQueue as any).workerOpts.limiter).toEqual({ max: 20, duration: 1000 });
    expect((backfillSyncEntityQueue as any).workerOpts.limiter).toEqual({
      max: 10,
      duration: 1000
    });
    expect(backfill.handler).toBe(live.handler);
  });
});

let organization = { oid: 1n, id: 'org_1', name: 'Acme', status: 'active' };

let consumer = {
  oid: 10n,
  id: 'con_1',
  name: 'Ada',
  email: 'ada@example.com',
  isServiceAccount: false,
  organization,
  profiles: [{ id: 'cop_1', email: 'ada@example.com', status: 'active' }],
  instanceConsumers: []
};

let createDevice = (overrides: Record<string, any> = {}) => ({
  oid: 20n,
  id: 'codv_1',
  status: 'active',
  name: "Ada's Mac",
  os: 'macos',
  arch: 'aarch64',
  appVersion: '0.2.0',
  installationId: 'install-1',
  instance: { id: 'inst_1', organization },
  consumerProfile: { consumer },
  clients: [
    { name: 'Claude Code', mcpClientType: { key: 'claude-code' } },
    { name: 'Cursor', mcpClientType: { key: 'cursor' } }
  ],
  detections: [],
  detectionReportedAt: new Date(),
  ...overrides
});

describe('agent-tracking/sync/entity', () => {
  beforeEach(() => {
    resetMocks();
    mocks.agentTracking.entity.upsert.mockImplementation(async input => ({
      id: `gen_${input.kind}`,
      ...input
    }));
  });

  it('does nothing while agent tracking is not configured', async () => {
    mocks.enabled.value = false;

    await run({ type: 'consumer', id: 'con_1' });

    expect(db.consumer.findUnique).not.toHaveBeenCalled();
    expect(mocks.agentTracking.entity.upsert).not.toHaveBeenCalled();
  });

  it.each([
    ['consumer', () => vi.mocked(db.consumer.findUnique).mockResolvedValue(consumer as any)],
    [
      'device',
      () => vi.mocked(db.consumerDevice.findUnique).mockResolvedValue(createDevice() as any)
    ],
    [
      'device',
      () =>
        vi
          .mocked(db.consumerDevice.findUnique)
          .mockResolvedValue(createDevice({ status: 'revoked' }) as any)
    ]
  ] as const)(
    'leaves a %s alone while its organization does not have the agent tracking flag',
    async (type, load) => {
      mocks.flagged.value = false;
      load();

      await run({ type, id: 'any' });

      expect(mocks.flagChecks).toEqual([
        expect.objectContaining({ organization: expect.objectContaining({ id: 'org_1' }) })
      ]);
      expect(mocks.agentTracking.organization.upsert).not.toHaveBeenCalled();
      expect(mocks.agentTracking.entity.upsert).not.toHaveBeenCalled();
      expect(mocks.agentTracking.entity.getByRef).not.toHaveBeenCalled();
      expect(mocks.agentTracking.entity.archive).not.toHaveBeenCalled();
      expect(mocks.agentTracking.link.upsert).not.toHaveBeenCalled();
    }
  );

  it('upserts a consumer as a user entity', async () => {
    vi.mocked(db.consumer.findUnique).mockResolvedValue(consumer as any);

    await run({ type: 'consumer', id: 'con_1' });

    expect(mocks.agentTracking.organization.upsert).toHaveBeenCalledWith(
      {
        ref: 'org_1',
        name: 'Acme'
      },
      undefined
    );
    expect(mocks.agentTracking.entity.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org_1',
        kind: 'user',
        source: 'metorial.consumer',
        ref: 'con_1'
      })
    );
    expect(links.organization.has(1n)).toBe(true);
  });

  it('syncs a consumer without upserting a linked organization', async () => {
    links.organization.add(1n);
    vi.mocked(db.consumer.findUnique).mockResolvedValue(consumer as any);

    await run({ type: 'consumer', id: 'con_1' });

    expect(mocks.agentTracking.organization.upsert).not.toHaveBeenCalled();
    expect(mocks.agentTracking.entity.upsert).toHaveBeenCalledTimes(1);
  });

  it('relinks the organization once when the service lost it, then syncs the consumer', async () => {
    links.organization.add(1n);
    mocks.agentTracking.entity.upsert.mockRejectedValueOnce(
      new ServiceError(notFoundError('organization'))
    );
    vi.mocked(db.consumer.findUnique).mockResolvedValue(consumer as any);

    await run({ type: 'consumer', id: 'con_1' });

    expect(mocks.agentTracking.organization.upsert).toHaveBeenCalledTimes(1);
    expect(mocks.agentTracking.entity.upsert).toHaveBeenCalledTimes(2);
    expect(links.organization.has(1n)).toBe(true);
  });

  it('skips consumers that no longer exist or whose organization was deleted', async () => {
    vi.mocked(db.consumer.findUnique).mockResolvedValueOnce(null);
    await run({ type: 'consumer', id: 'con_gone' });

    vi.mocked(db.consumer.findUnique).mockResolvedValueOnce({
      ...consumer,
      organization: { ...organization, status: 'deleted' }
    } as any);
    await run({ type: 'consumer', id: 'con_1' });

    expect(mocks.agentTracking.entity.upsert).not.toHaveBeenCalled();
  });

  it('upserts an active device, its owner link and its detected clients', async () => {
    vi.mocked(db.consumerDevice.findUnique).mockResolvedValue(createDevice() as any);

    await run({ type: 'device', id: 'codv_1' });

    let kinds = mocks.agentTracking.entity.upsert.mock.calls.map(([input]) => [
      input.kind,
      input.ref
    ]);
    expect(kinds).toEqual([
      ['user', 'con_1'],
      ['device', 'codv_1'],
      ['agent', 'claude-code'],
      ['agent', 'cursor']
    ]);
    expect(mocks.agentTracking.link.upsert).toHaveBeenCalledWith({
      organizationId: 'org_1',
      fromId: 'gen_device',
      toId: 'gen_user',
      type: 'owned_by',
      origin: 'sync',
      reach: 'from_now'
    });
    expect(mocks.agentTracking.entity.archive).not.toHaveBeenCalled();
  });

  it('upserts the agents detected on a device once, next to its configured clients', async () => {
    vi.mocked(db.consumerDevice.findUnique).mockResolvedValue(
      createDevice({
        detections: [{ toolKey: 'cursor' }, { toolKey: 'ollama' }, { toolKey: 'retired-tool' }]
      }) as any
    );

    await run({ type: 'device', id: 'codv_1' });

    let agents = mocks.agentTracking.entity.upsert.mock.calls
      .map(([input]) => input)
      .filter(input => input.kind == 'agent')
      .map(input => [input.ref, input.name]);
    expect(agents).toEqual([
      ['claude-code', 'Claude Code'],
      ['cursor', 'Cursor'],
      ['ollama', 'Ollama']
    ]);
  });

  it('leaves detected agents out while detection is not active', async () => {
    mocks.aiToolDetection.value = false;
    vi.mocked(db.consumerDevice.findUnique).mockResolvedValue(
      createDevice({ detections: [{ toolKey: 'ollama' }] }) as any
    );

    await run({ type: 'device', id: 'codv_1' });

    let agents = mocks.agentTracking.entity.upsert.mock.calls
      .map(([input]) => input)
      .filter(input => input.kind == 'agent')
      .map(input => input.ref);
    expect(agents).toEqual(['claude-code', 'cursor']);
  });

  it('only loads detections from reports that are not stale', async () => {
    vi.mocked(db.consumerDevice.findUnique).mockResolvedValue(createDevice() as any);

    await run({ type: 'device', id: 'codv_1' });

    expect(vi.mocked(db.consumerDevice.findUnique).mock.calls[0]![0]).toMatchObject({
      include: {
        detections: {
          where: {
            goneAt: null,
            consumerDevice: { detectionReportedAt: { gte: staleCutoff } }
          }
        }
      }
    });
  });

  it('archives the entity of an ended device', async () => {
    vi.mocked(db.consumerDevice.findUnique).mockResolvedValue(
      createDevice({ status: 'revoked' }) as any
    );
    mocks.agentTracking.entity.getByRef.mockResolvedValue({
      id: 'gen_device_1',
      status: 'managed'
    });

    await run({ type: 'device', id: 'codv_1' });

    expect(mocks.agentTracking.entity.getByRef).toHaveBeenCalledWith({
      organizationId: 'org_1',
      kind: 'device',
      source: 'metorial.device',
      ref: 'codv_1'
    });
    expect(mocks.agentTracking.entity.archive).toHaveBeenCalledWith({
      organizationId: 'org_1',
      entityId: 'gen_device_1'
    });
    expect(mocks.agentTracking.entity.upsert).not.toHaveBeenCalled();
    expect(mocks.agentTracking.link.upsert).not.toHaveBeenCalled();
    expect(mocks.agentTracking.organization.upsert).not.toHaveBeenCalled();
  });

  it.each([
    ['never synced', null],
    ['already archived', { id: 'gen_device_1', status: 'archived' }],
    ['merged into another device', { id: 'gen_device_1', status: 'merged' }]
  ])('leaves an ended device alone when it was %s', async (_, entity) => {
    vi.mocked(db.consumerDevice.findUnique).mockResolvedValue(
      createDevice({ status: 'revoked' }) as any
    );
    mocks.agentTracking.entity.getByRef.mockResolvedValue(entity);

    await run({ type: 'device', id: 'codv_1' });

    expect(mocks.agentTracking.entity.archive).not.toHaveBeenCalled();
  });
});

let createGroup = (overrides: Record<string, any> = {}) => ({
  oid: 30n,
  id: 'cgrp_1',
  name: 'Platform',
  status: 'active',
  type: 'default',
  isDefault: false,
  isDefaultEveryoneGroup: false,
  ssoGroupIds: ['sso_platform'],
  surfaceOid: 40n,
  surface: { status: 'active', organization },
  ...overrides
});

describe('agent-tracking/sync/entity groups', () => {
  beforeEach(() => {
    resetMocks();
    vi.mocked(db.consumerGroup.findUnique).mockResolvedValue(createGroup() as any);
    vi.mocked(db.consumerProfile.findMany).mockResolvedValue([
      { id: 'cop_1', consumer: { id: 'con_1' } },
      { id: 'cop_2', consumer: { id: 'con_2' } },
      { id: 'cop_3', consumer: { id: 'con_1' } }
    ] as any);
    mocks.agentTracking.entity.upsert.mockImplementation(async (input: any) => ({
      id: `gen_${input.kind}_${input.ref}`,
      ...input
    }));
    mocks.agentTracking.entity.getByRef.mockImplementation(async (input: any) => ({
      id: `gen_${input.kind}_${input.ref}`,
      status: 'managed'
    }));
  });

  it('upserts the team and replaces its members with the users of the group', async () => {
    await run({ type: 'group', id: 'cgrp_1' });

    expect(mocks.agentTracking.entity.upsert).toHaveBeenCalledTimes(1);
    expect(mocks.agentTracking.entity.upsert).toHaveBeenCalledWith({
      organizationId: 'org_1',
      kind: 'team',
      source: 'metorial.consumer_group',
      ref: 'cgrp_1',
      name: 'Platform',
      attributes: {},
      identifiers: []
    });
    expect(db.consumerProfile.findMany).toHaveBeenCalledWith({
      where: {
        surfaceOid: 40n,
        status: 'active',
        OR: [
          { groups: { some: { groupOid: 30n } } },
          { ssoGroupIds: { hasSome: ['sso_platform'] } }
        ],
        id: undefined
      },
      orderBy: { id: 'asc' },
      take: 500,
      select: { id: true, consumer: { select: { id: true } } }
    });
    expect(mocks.agentTracking.link.replaceSet).toHaveBeenCalledWith({
      organizationId: 'org_1',
      toId: 'gen_team_cgrp_1',
      type: 'member_of',
      origin: 'sync',
      from: [{ entityId: 'gen_user_con_1' }, { entityId: 'gen_user_con_2' }],
      reach: 'from_now'
    });
  });

  it('upserts a member the service lacks or holds archived, and follows the result', async () => {
    mocks.agentTracking.entity.getByRef.mockImplementation(async (input: any) =>
      input.ref == 'con_1' ? null : { id: 'gen_old', status: 'archived' }
    );
    vi.mocked(db.consumer.findUniqueOrThrow).mockImplementation((async ({ where }: any) => ({
      ...consumer,
      id: where.id
    })) as any);

    await run({ type: 'group', id: 'cgrp_1' });

    expect(db.consumer.findUniqueOrThrow).toHaveBeenCalledTimes(2);
    expect(mocks.agentTracking.entity.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'user', ref: 'con_2' })
    );
    expect(mocks.agentTracking.link.replaceSet).toHaveBeenCalledWith(
      expect.objectContaining({
        from: [{ entityId: 'gen_user_con_1' }, { entityId: 'gen_user_con_2' }]
      })
    );
  });

  it('reads every member page', async () => {
    let page = Array.from({ length: 500 }, (_, index) => ({
      id: `cop_${String(index).padStart(3, '0')}`,
      consumer: { id: `con_${index}` }
    }));
    vi.mocked(db.consumerProfile.findMany)
      .mockResolvedValueOnce(page as any)
      .mockResolvedValueOnce([{ id: 'cop_999', consumer: { id: 'con_last' } }] as any);

    await run({ type: 'group', id: 'cgrp_1' });

    expect(db.consumerProfile.findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: expect.objectContaining({ surfaceOid: 40n, id: { gt: 'cop_499' } })
      })
    );
    let [call] = mocks.agentTracking.link.replaceSet.mock.calls;
    expect(call![0].from).toHaveLength(501);
  });

  it('takes in the last 30 days of usage on the first sync of a team', async () => {
    mocks.agentTracking.entity.getByRef.mockImplementation(async (input: any) =>
      input.kind == 'team' ? null : { id: `gen_${input.kind}_${input.ref}`, status: 'managed' }
    );

    await run({ type: 'group', id: 'cgrp_1' });

    expect(mocks.agentTracking.entity.getByRef).toHaveBeenCalledWith({
      organizationId: 'org_1',
      kind: 'team',
      source: 'metorial.consumer_group',
      ref: 'cgrp_1'
    });
    expect(mocks.agentTracking.link.replaceSet).toHaveBeenCalledWith(
      expect.objectContaining({ toId: 'gen_team_cgrp_1', reach: 'past_30_days' })
    );
  });

  it('creates no team for a new group without members', async () => {
    mocks.agentTracking.entity.getByRef.mockResolvedValue(null);
    vi.mocked(db.consumerProfile.findMany).mockResolvedValue([]);

    await run({ type: 'group', id: 'cgrp_1' });

    expect(mocks.agentTracking.entity.upsert).not.toHaveBeenCalled();
    expect(mocks.agentTracking.link.replaceSet).not.toHaveBeenCalled();
  });

  it('archives nothing for a group deleted before its team was ever created', async () => {
    vi.mocked(db.consumerGroup.findUnique).mockResolvedValue(
      createGroup({ status: 'archived' }) as any
    );
    mocks.agentTracking.entity.getByRef.mockResolvedValue(null);

    await run({ type: 'group', id: 'cgrp_1' });

    expect(mocks.agentTracking.entity.archive).not.toHaveBeenCalled();
    expect(mocks.agentTracking.entity.upsert).not.toHaveBeenCalled();
  });

  it('never sends a partial member set when a member cannot be resolved', async () => {
    mocks.agentTracking.entity.getByRef.mockImplementation(async (input: any) => {
      if (input.ref == 'con_2') throw new Error('connection reset');
      return { id: `gen_${input.kind}_${input.ref}`, status: 'managed' };
    });

    await expect(run({ type: 'group', id: 'cgrp_1' })).rejects.toThrow('connection reset');

    expect(mocks.agentTracking.link.replaceSet).not.toHaveBeenCalled();
  });

  it('empties the team of a group without members', async () => {
    vi.mocked(db.consumerProfile.findMany).mockResolvedValue([]);

    await run({ type: 'group', id: 'cgrp_1' });

    expect(mocks.agentTracking.link.replaceSet).toHaveBeenCalledWith(
      expect.objectContaining({ toId: 'gen_team_cgrp_1', from: [] })
    );
  });

  it.each([
    ['archived', { status: 'archived' }],
    ['on an archived surface', { surface: { status: 'archived', organization } }],
    ['a personal group', { type: 'user_access' }],
    ['a default group', { isDefault: true }],
    ['the managed everyone group', { isDefault: true, isDefaultEveryoneGroup: true }]
  ])('archives the team of a group that is %s', async (_, overrides) => {
    vi.mocked(db.consumerGroup.findUnique).mockResolvedValue(createGroup(overrides) as any);

    await run({ type: 'group', id: 'cgrp_1' });

    expect(mocks.agentTracking.entity.getByRef).toHaveBeenCalledWith({
      organizationId: 'org_1',
      kind: 'team',
      source: 'metorial.consumer_group',
      ref: 'cgrp_1'
    });
    expect(mocks.agentTracking.entity.archive).toHaveBeenCalledWith({
      organizationId: 'org_1',
      entityId: 'gen_team_cgrp_1'
    });
    expect(mocks.agentTracking.entity.upsert).not.toHaveBeenCalled();
    expect(mocks.agentTracking.link.replaceSet).not.toHaveBeenCalled();
  });

  it('leaves a group alone while its organization does not have the flag', async () => {
    mocks.flagged.value = false;

    await run({ type: 'group', id: 'cgrp_1' });

    expect(mocks.agentTracking.entity.upsert).not.toHaveBeenCalled();
    expect(mocks.agentTracking.link.replaceSet).not.toHaveBeenCalled();
  });
});
