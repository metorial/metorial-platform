import { notFoundError, ServiceError } from '@lowerdeck/error';
import { LockAcquisitionError } from '@lowerdeck/lock';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  findUnique: vi.fn(),
  ensureBacking: vi.fn()
}));

vi.mock('@metorial/db', () => ({
  db: { magicMcpEndpoint: { findMany: mocks.findMany, findUnique: mocks.findUnique } }
}));

vi.mock('@metorial/queue', () => ({
  createQueue: () => ({
    add: vi.fn(),
    addMany: vi.fn(),
    process: (handler: unknown) => ({ handler })
  }),
  QueueRetryError: class QueueRetryError extends Error {}
}));

vi.mock('../src/lib/backing', () => ({
  ensureMagicMcpEndpointBacking: mocks.ensureBacking
}));

import { QueueRetryError } from '@metorial/queue';
import {
  magicMcpEndpointResyncManyQueueProcessor,
  magicMcpEndpointResyncSingleQueue,
  magicMcpEndpointResyncSingleQueueProcessor
} from '../src/queues/lifecycle/magicMcpEndpointResync';

let endpoint = {
  id: 'mgep_1',
  instance: { oid: 10n }
};

let eligibleEndpoints = {
  status: 'active',
  OR: [{ consumerProfileOid: null }, { consumerProfile: { status: 'active' } }]
};

let resync = (
  magicMcpEndpointResyncSingleQueueProcessor as unknown as {
    handler: (data: { magicMcpEndpointId: string }) => Promise<void>;
  }
).handler;

let findAffectedEndpoints = (
  magicMcpEndpointResyncManyQueueProcessor as unknown as {
    handler: (data: { connectionAccountOids: string[] }) => Promise<void>;
  }
).handler;

beforeEach(() => {
  vi.resetAllMocks();
  mocks.findUnique.mockResolvedValue(endpoint);
});

describe('Magic MCP endpoint resync', () => {
  it('only fans out to active endpoints with an active consumer profile or no consumer profile', async () => {
    mocks.findMany.mockResolvedValue([endpoint]);

    await findAffectedEndpoints({ connectionAccountOids: ['12'] });

    expect(mocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          ...eligibleEndpoints,
          AND: { OR: [{ members: { some: { connectionAccountOid: { in: [12n] } } } }] }
        })
      })
    );
    expect(magicMcpEndpointResyncSingleQueue.addMany).toHaveBeenCalledWith([
      { magicMcpEndpointId: endpoint.id }
    ]);
  });

  it('checks eligibility again when a queued endpoint is processed', async () => {
    mocks.findUnique.mockResolvedValue(null);

    await resync({ magicMcpEndpointId: endpoint.id });

    expect(mocks.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: endpoint.id, ...eligibleEndpoints } })
    );
    expect(mocks.ensureBacking).not.toHaveBeenCalled();
  });

  it('resyncs eligible endpoints through the normal backing path', async () => {
    await resync({ magicMcpEndpointId: endpoint.id });

    expect(mocks.ensureBacking).toHaveBeenCalledExactlyOnceWith({
      instance: endpoint.instance,
      endpoint,
      isReconciliation: true
    });
  });

  it.each(['identity.actor', 'identity'])(
    'stops after a missing %s without attempting a backing write under a different owner',
    async entity => {
      mocks.ensureBacking.mockRejectedValue(new ServiceError(notFoundError(entity, 'gone')));
      let warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

      try {
        await expect(resync({ magicMcpEndpointId: endpoint.id })).resolves.toBeUndefined();
        expect(mocks.ensureBacking).toHaveBeenCalledOnce();
        expect(warn).toHaveBeenCalledWith(expect.any(String), {
          magicMcpEndpointId: endpoint.id,
          entity
        });
      } finally {
        warn.mockRestore();
      }
    }
  );

  it('retries lock contention and surfaces unrelated lookup errors', async () => {
    let unrelated = new ServiceError(notFoundError('provider.deployment', 'gone'));
    mocks.ensureBacking
      .mockRejectedValueOnce(new LockAcquisitionError(new Error('contended')))
      .mockRejectedValueOnce(unrelated);

    await expect(resync({ magicMcpEndpointId: endpoint.id })).rejects.toBeInstanceOf(
      QueueRetryError
    );
    await expect(resync({ magicMcpEndpointId: endpoint.id })).rejects.toBe(unrelated);
  });
});
