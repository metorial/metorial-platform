import { beforeEach, describe, expect, it, vi } from 'vitest';

let genesis = { machine: { hibernate: vi.fn() } };

let processors: Record<string, (data: any) => Promise<void>> = {};
let queues: Record<string, { add: any }> = {};

let db = { sandboxMachine: { findMany: vi.fn() } };

vi.mock('../src/lib/regions', () => ({ getRegionClient: vi.fn(() => genesis) }));
vi.mock('@metorial/db', () => ({ db }));
vi.mock('@metorial/queue', () => ({
  combineQueueProcessors: vi.fn((list: any[]) => list),
  createQueue: vi.fn((opts: { name: string }) => {
    let queue = {
      add: vi.fn(),
      process: (fn: (data: any) => Promise<void>) => {
        processors[opts.name] = fn;
        return fn;
      }
    };
    queues[opts.name] = queue;

    return queue;
  })
}));

let { hibernateInstanceMachines } = await import('../src/queues/instanceHibernate');

let machine = (oid: bigint) => ({
  oid,
  id: `machine-${oid}`,
  tenant: { id: 'tenant-1', region: { id: 'region-1' } }
});

describe('instance hibernate', () => {
  beforeEach(() => {
    genesis.machine.hibernate.mockReset();
    db.sandboxMachine.findMany.mockReset();
  });

  it('enqueues a hibernate run for the instance', async () => {
    await hibernateInstanceMachines({ instanceId: 'inst-1' });

    expect(queues['sbx/instance/hibernate']!.add).toHaveBeenCalledWith({
      instanceId: 'inst-1'
    });
  });

  it('hibernates every active machine of the instance only', async () => {
    db.sandboxMachine.findMany.mockResolvedValue([machine(1n), machine(2n)]);

    await processors['sbx/instance/hibernate']!({ instanceId: 'inst-1' });

    expect(db.sandboxMachine.findMany.mock.calls[0]![0].where).toMatchObject({
      instance: { id: 'inst-1' },
      status: 'active'
    });
    expect(genesis.machine.hibernate).toHaveBeenCalledTimes(2);
    expect(genesis.machine.hibernate).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      machineId: 'machine-1'
    });
  });

  it('keeps going when a machine is already gone or not hibernatable', async () => {
    db.sandboxMachine.findMany.mockResolvedValue([machine(1n), machine(2n)]);
    let { ServiceError, notFoundError } = await import('@lowerdeck/error');
    genesis.machine.hibernate.mockRejectedValueOnce(
      new ServiceError(notFoundError('machine'))
    );

    await processors['sbx/instance/hibernate']!({ instanceId: 'inst-1' });

    expect(genesis.machine.hibernate).toHaveBeenCalledTimes(2);
  });

  it('rethrows unexpected errors so the job retries', async () => {
    db.sandboxMachine.findMany.mockResolvedValue([machine(1n)]);
    genesis.machine.hibernate.mockRejectedValueOnce(new Error('boom'));

    await expect(
      processors['sbx/instance/hibernate']!({ instanceId: 'inst-1' })
    ).rejects.toThrow('boom');
  });
});
