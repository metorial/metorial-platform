import { beforeEach, describe, expect, it, vi } from 'vitest';

let captured = vi.hoisted(() => ({ config: undefined as any, start: undefined as any }));

vi.mock('@lowerdeck/backfill', () => ({
  createBackfill: vi.fn(config => {
    captured.config = config;
    captured.start = vi.fn();
    return { key: config.key, processor: { name: 'processor' }, start: captured.start };
  })
}));

vi.mock('@metorial/db', () => ({
  db: {
    instance: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      updateMany: vi.fn(),
      count: vi.fn()
    }
  }
}));

vi.mock('@metorial/config', () => ({
  getConfig: () => ({ redisUrl: 'redis://localhost:6379' })
}));

vi.mock('@metorial/queue', () => ({
  QueueRetryError: class QueueRetryError extends Error {
    constructor(message?: string) {
      super(message);
      this.name = 'QueueRetryError';
    }
  }
}));

vi.mock('../src/services', () => ({
  instanceService: {
    generateInstanceSlug: vi.fn()
  }
}));

const { db } = await import('@metorial/db');
const { instanceService } = await import('../src/services');
const { startProjectInstanceReconciliation } =
  await import('../src/queues/reconcileProjectInstances');

describe('reconcileProjectInstances backfill', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('is started manually through the backfill', async () => {
    expect(captured.config.start).toBe('manual');

    await startProjectInstanceReconciliation();

    expect(captured.start).toHaveBeenCalledTimes(1);
  });

  it('scans active unreconciled instances by id cursor', async () => {
    (db.instance.findMany as any).mockResolvedValue([{ id: 'instance-1' }]);

    let page = await captured.config.scan({ cursor: 'instance-0', take: 500 });

    expect(db.instance.findMany).toHaveBeenCalledWith({
      where: { status: 'active', hasBeenReconciled2: false, id: { gt: 'instance-0' } },
      orderBy: { id: 'asc' },
      take: 500,
      select: { id: true }
    });
    expect(page.items).toEqual([{ id: 'instance-1' }]);
  });

  it('counts remaining instances with the same predicate', async () => {
    (db.instance.count as any).mockResolvedValue(3);

    expect(await captured.config.remaining()).toBe(3);
    expect(db.instance.count).toHaveBeenCalledWith({
      where: { status: 'active', hasBeenReconciled2: false }
    });
  });

  it('reconciles a single instance by generating a slug and updating it', async () => {
    let instance = {
      id: 'instance-1',
      slug: 'old-slug',
      oldSlug: null,
      organization: { id: 'organization-1', slug: 'organization-one' },
      project: { id: 'project-1', name: 'Project One' }
    };

    (db.instance.findUnique as any).mockResolvedValue(instance);
    (instanceService.generateInstanceSlug as any).mockResolvedValue('new-slug');

    await captured.config.process({ id: 'instance-1' });

    expect(db.instance.findUnique).toHaveBeenCalledWith({
      where: { id: 'instance-1' },
      include: { project: true, organization: true }
    });
    expect(instanceService.generateInstanceSlug).toHaveBeenCalledWith({
      organization: instance.organization,
      project: instance.project,
      input: instance
    });
    expect(db.instance.updateMany).toHaveBeenCalledWith({
      where: { id: 'instance-1', oldSlug: null, hasBeenReconciled2: false },
      data: {
        hasBeenReconciled2: true,
        slug: 'new-slug',
        oldSlug: 'old-slug',
        previousSlugs: { push: 'old-slug' }
      }
    });
  });

  it('skips instances that already have an old slug', async () => {
    (db.instance.findUnique as any).mockResolvedValue({ id: 'instance-1', oldSlug: 'x' });

    expect(await captured.config.process({ id: 'instance-1' })).toBe('skipped');
    expect(db.instance.updateMany).not.toHaveBeenCalled();
  });

  it('retries when the instance is not found yet', async () => {
    (db.instance.findUnique as any).mockResolvedValue(null);

    await expect(captured.config.process({ id: 'instance-1' })).rejects.toThrow();
  });
});
