import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  gateway: {
    consumer: { update: vi.fn(), delete: vi.fn(), list: vi.fn() }
  },
  enabled: { value: true }
}));

vi.mock('@metorial/queue', () => ({
  combineQueueProcessors: vi.fn(processors => processors),
  dailyPacedDelay: () => ({ delay: 1000 }),
  createQueue: vi.fn(config => ({
    name: config.name,
    add: vi.fn(),
    addManyWithOps: vi.fn(),
    process: vi.fn(handler => ({ handler }))
  }))
}));

vi.mock('@metorial/cron', () => ({ createCron: vi.fn(() => ({})) }));

vi.mock('@metorial/db', () => ({
  db: {
    instanceConsumer: { findMany: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn() }
  }
}));

vi.mock('../src/lib/client', () => ({
  getAiGateway: () => (mocks.enabled.value ? mocks.gateway : null),
  isAiGatewayEnabled: () => mocks.enabled.value,
  ignoreNotFound: (promise: Promise<unknown>) => promise
}));

import { db } from '@metorial/db';
import {
  reconcileConsumerQueue,
  reconcileConsumerQueueProcessor,
  reconcileConsumersManyQueue,
  reconcileConsumersManyQueueProcessor,
  syncConsumerQueue,
  syncConsumerQueueProcessor
} from '../src/queues/syncConsumer';

let run = (processor: unknown, data: unknown) => (processor as any).handler(data);

let instanceConsumer = {
  id: 'icon_1',
  name: 'Ada',
  email: 'ada@example.com',
  consumer: { id: 'con_1' },
  instance: { id: 'inst_1', organization: { id: 'org_1' } }
};

let gatewayConsumer = (ref: string) => ({
  ref,
  parentRef: 'con_old',
  instanceRef: 'inst_1',
  organizationRef: 'org_1'
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.enabled.value = true;
});

describe('consumer sync', () => {
  it('updates the mirror of an instance consumer with its name, email and parent', async () => {
    vi.mocked(db.instanceConsumer.findUnique).mockResolvedValue(instanceConsumer as any);

    await run(syncConsumerQueueProcessor, { type: 'instance_consumer', id: 'icon_1' });

    expect(mocks.gateway.consumer.update).toHaveBeenCalledWith({
      organizationId: 'org_1',
      instanceId: 'inst_1',
      ref: 'icon_1',
      parentRef: 'con_1',
      name: 'Ada',
      email: 'ada@example.com'
    });
  });

  it('fans a consumer change out to each of its instance consumers', async () => {
    vi.mocked(db.instanceConsumer.findMany).mockResolvedValue([
      { id: 'icon_1' },
      { id: 'icon_2' }
    ] as any);

    await run(syncConsumerQueueProcessor, { type: 'consumer', id: 'con_1' });

    expect(syncConsumerQueue.addManyWithOps).toHaveBeenCalledWith([
      {
        data: { type: 'instance_consumer', id: 'icon_1' },
        opts: { id: 'instance_consumer:icon_1' }
      },
      {
        data: { type: 'instance_consumer', id: 'icon_2' },
        opts: { id: 'instance_consumer:icon_2' }
      }
    ]);
    expect(mocks.gateway.consumer.update).not.toHaveBeenCalled();
  });

  it('does nothing when the gateway is off', async () => {
    mocks.enabled.value = false;

    await run(syncConsumerQueueProcessor, { type: 'instance_consumer', id: 'icon_1' });

    expect(db.instanceConsumer.findUnique).not.toHaveBeenCalled();
  });
});

describe('consumer reconcile', () => {
  it('checks every mirror of a page and continues with a paced delay', async () => {
    mocks.gateway.consumer.list.mockResolvedValue({
      items: [gatewayConsumer('icon_1'), gatewayConsumer('icon_2')],
      nextCursor: 'agcn_2'
    });

    await run(reconcileConsumersManyQueueProcessor, {});

    expect(mocks.gateway.consumer.list).toHaveBeenCalledWith({
      parentRef: undefined,
      cursor: undefined,
      limit: 500
    });
    expect(reconcileConsumerQueue.addManyWithOps).toHaveBeenCalledWith([
      {
        data: { organizationId: 'org_1', instanceId: 'inst_1', ref: 'icon_1' },
        opts: { id: 'icon_1' }
      },
      {
        data: { organizationId: 'org_1', instanceId: 'inst_1', ref: 'icon_2' },
        opts: { id: 'icon_2' }
      }
    ]);
    expect(reconcileConsumersManyQueue.add).toHaveBeenCalledWith(
      { cursor: 'agcn_2' },
      { delay: 1000 }
    );
  });

  it('walks the mirrors of a deleted consumer without waiting', async () => {
    mocks.gateway.consumer.list.mockResolvedValue({
      items: [gatewayConsumer('icon_1')],
      nextCursor: 'agcn_1'
    });

    await run(reconcileConsumersManyQueueProcessor, { parentRef: 'con_old' });

    expect(mocks.gateway.consumer.list).toHaveBeenCalledWith(
      expect.objectContaining({ parentRef: 'con_old' })
    );
    expect(reconcileConsumersManyQueue.add).toHaveBeenCalledWith(
      { parentRef: 'con_old', cursor: 'agcn_1' },
      undefined
    );
  });

  it('stops on the last page', async () => {
    mocks.gateway.consumer.list.mockResolvedValue({ items: [], nextCursor: null });

    await run(reconcileConsumersManyQueueProcessor, {});

    expect(reconcileConsumerQueue.addManyWithOps).not.toHaveBeenCalled();
    expect(reconcileConsumersManyQueue.add).not.toHaveBeenCalled();
  });

  it('deletes the mirror of an instance consumer that is gone', async () => {
    vi.mocked(db.instanceConsumer.findFirst).mockResolvedValue(null);

    await run(reconcileConsumerQueueProcessor, {
      organizationId: 'org_1',
      instanceId: 'inst_1',
      ref: 'icon_1'
    });

    expect(db.instanceConsumer.findFirst).toHaveBeenCalledWith({
      where: { id: 'icon_1', instance: { id: 'inst_1' } },
      include: { consumer: true }
    });
    expect(mocks.gateway.consumer.delete).toHaveBeenCalledWith({
      organizationId: 'org_1',
      instanceId: 'inst_1',
      ref: 'icon_1'
    });
    expect(mocks.gateway.consumer.update).not.toHaveBeenCalled();
  });

  it('moves a merged instance consumer to its surviving parent instead of deleting it', async () => {
    vi.mocked(db.instanceConsumer.findFirst).mockResolvedValue(instanceConsumer as any);

    await run(reconcileConsumerQueueProcessor, {
      organizationId: 'org_1',
      instanceId: 'inst_1',
      ref: 'icon_1'
    });

    expect(mocks.gateway.consumer.update).toHaveBeenCalledWith(
      expect.objectContaining({ ref: 'icon_1', parentRef: 'con_1' })
    );
    expect(mocks.gateway.consumer.delete).not.toHaveBeenCalled();
  });
});
