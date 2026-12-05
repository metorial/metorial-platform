import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  db: {
    functionVersion: { findMany: vi.fn() }
  },
  forgeDelete: vi.fn(),
  lambdaDelete: vi.fn(),
  enqueue: vi.fn()
}));

vi.mock('../db', () => ({ db: mocks.db }));
vi.mock('../storage', () => ({ storage: {} }));
vi.mock('../forge', () => ({ forge: { tenant: { delete: mocks.forgeDelete } } }));
vi.mock('../providers', () => ({
  providers: [{ provider: { oid: 10n }, deleteFunctionVersion: mocks.lambdaDelete }]
}));
vi.mock('@lowerdeck/queue', async importOriginal => ({
  ...(await importOriginal<typeof import('@lowerdeck/queue')>()),
  createQueue: () => ({ process: () => ({}), add: vi.fn() }),
  createObjectDeleteQueue: () => ({ enqueue: mocks.enqueue, processor: {} }),
  combineQueueProcessors: () => ({})
}));

import { QueueRetryError } from '@lowerdeck/queue';
import { purgeDeletedTenantPhases } from './purgeDeletedTenant';

let tenant = { oid: 1n, id: 'fbt_1', identifier: 'mte-pro-1' } as any;

let phase = (name: string) => purgeDeletedTenantPhases.find(p => p.name === name)!.run;

describe('Function Bay tenant purge', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('removes provider resources before rows and skips unknown providers', async () => {
    expect(purgeDeletedTenantPhases.map(p => p.name).slice(0, 2)).toEqual([
      'providerResources',
      'forgeTenant'
    ]);

    let versions = [
      { id: 'fv_1', runtime: { providerOid: 10n } },
      { id: 'fv_2', runtime: { providerOid: 99n } }
    ];
    mocks.db.functionVersion.findMany.mockResolvedValue(versions);

    await expect(phase('providerResources')(tenant)).resolves.toEqual({
      hasMore: false,
      cursor: 'fv_2'
    });
    expect(mocks.lambdaDelete).toHaveBeenCalledTimes(1);
    expect(mocks.lambdaDelete).toHaveBeenCalledWith({ functionVersion: versions[0] });
  });

  it('waits for the Forge tenant to finish deleting', async () => {
    mocks.forgeDelete.mockResolvedValueOnce({ status: 'deleting' });
    await expect(phase('forgeTenant')(tenant)).rejects.toBeInstanceOf(QueueRetryError);
    expect(mocks.forgeDelete).toHaveBeenCalledWith({ tenantId: 'mte-pro-1' });

    mocks.forgeDelete.mockResolvedValueOnce({ status: 'deleted' });
    await expect(phase('forgeTenant')(tenant)).resolves.toEqual({ hasMore: false });
  });
});
