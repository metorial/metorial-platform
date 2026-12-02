import { beforeEach, describe, expect, it, vi } from 'vitest';

let { db } = vi.hoisted(() => ({
  db: {
    accessBlock: {
      findFirst: vi.fn(),
      create: vi.fn(),
      deleteMany: vi.fn(),
      findMany: vi.fn()
    }
  }
}));

vi.mock('@lowerdeck/service', () => ({
  Service: {
    create: vi.fn((_name: string, factory: () => unknown) => ({
      build: () => factory()
    }))
  }
}));
vi.mock('@mtsrc/auth-core-db/src/db', () => ({ db }));
vi.mock('@mtsrc/auth-core-db/src/id', () => ({
  getId: () => ({ oid: 1n, id: 'acb_1' })
}));

import { accessBlockService } from './accessBlock';

describe('accessBlockService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.accessBlock.findFirst.mockResolvedValue(null);
    db.accessBlock.create.mockImplementation(async ({ data }: any) => data);
  });

  it('normalises emails and domains when blocking', async () => {
    await accessBlockService.block({
      kind: 'email',
      value: ' Foo+bar@Example.com ',
      banRef: 'b1'
    });
    await accessBlockService.block({ kind: 'domain', value: '@Example.COM', banRef: 'b1' });

    expect(db.accessBlock.create).toHaveBeenNthCalledWith(1, {
      data: expect.objectContaining({ kind: 'email', value: 'foo@example.com', banRef: 'b1' })
    });
    expect(db.accessBlock.create).toHaveBeenNthCalledWith(2, {
      data: expect.objectContaining({ kind: 'domain', value: 'example.com', appOid: null })
    });
  });

  it('is idempotent on kind, value and banRef', async () => {
    db.accessBlock.findFirst.mockResolvedValue({ oid: 5n });

    await accessBlockService.block({ kind: 'domain', value: 'example.com', banRef: 'b1' });

    expect(db.accessBlock.create).not.toHaveBeenCalled();
  });

  it('matches the exact domain and every parent domain, but not the TLD alone', async () => {
    await accessBlockService.isEmailBlocked({ email: 'a@x.y.example.com', appOid: 1n });

    let where = db.accessBlock.findFirst.mock.calls[0]![0].where;
    expect(where.AND[0].OR).toEqual([
      { kind: 'email', value: 'a@x.y.example.com' },
      { kind: 'domain', value: { in: ['x.y.example.com', 'y.example.com', 'example.com'] } }
    ]);
    expect(where.OR).toEqual([{ appOid: 1n }, { appOid: null }]);
  });

  it('strips plus-addressing when matching email blocks', async () => {
    await accessBlockService.isEmailBlocked({ email: 'Foo+promo@example.com', appOid: 1n });

    let where = db.accessBlock.findFirst.mock.calls[0]![0].where;
    expect(where.AND[0].OR[0]).toEqual({ kind: 'email', value: 'foo@example.com' });
  });

  it('removes every block of a ban on unblock', async () => {
    db.accessBlock.deleteMany.mockResolvedValue({ count: 2 });

    await expect(accessBlockService.unblock({ banRef: 'b1' })).resolves.toEqual({
      removed: 2
    });
    expect(db.accessBlock.deleteMany).toHaveBeenCalledWith({ where: { banRef: 'b1' } });
  });

  it('throws account_disabled for banned users and blocked emails', async () => {
    let user = { status: 'banned', email: 'a@example.com', appOid: 1n };
    await expect(accessBlockService.assertUserAllowed({ user })).rejects.toMatchObject({
      data: { code: 'account_disabled' }
    });

    db.accessBlock.findFirst.mockResolvedValue({ oid: 1n });
    await expect(
      accessBlockService.assertUserAllowed({ user: { ...user, status: 'active' } })
    ).rejects.toMatchObject({ data: { code: 'account_disabled' } });

    db.accessBlock.findFirst.mockResolvedValue(null);
    await expect(
      accessBlockService.assertUserAllowed({ user: { ...user, status: 'active' } })
    ).resolves.toBeUndefined();
  });
});
