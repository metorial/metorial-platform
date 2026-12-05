import { describe, expect, it, vi } from 'vitest';
import { runPurgePage } from './executor';
import { parsePrismaSchema } from './graph';
import { createPurgePlan } from './planner';

let schema = `
enum Status {
  active
  deleted
}

model Organization {
  oid  BigInt @id
  name String
}

model Instance {
  oid             BigInt @id
  organizationOid BigInt
  organization    Organization @relation(fields: [organizationOid], references: [oid])
  status          Status
}

model Session {
  oid         BigInt   @id
  instanceOid BigInt
  instance    Instance @relation(fields: [instanceOid], references: [oid])
}

model Message {
  oid        BigInt  @id
  sessionOid BigInt
  session    Session @relation(fields: [sessionOid], references: [oid], onDelete: Cascade)
}

model Bookmark {
  oid        BigInt   @id
  sessionOid BigInt?
  session    Session? @relation(fields: [sessionOid], references: [oid], onDelete: Restrict)
}

model User {
  oid               BigInt   @id
  lastInstanceOid   BigInt?
  lastInstance      Instance? @relation(fields: [lastInstanceOid], references: [oid])
}

model Ledger {
  oid             BigInt @id
  organizationOid BigInt
}

model Pair {
  a           String
  b           String
  instanceOid BigInt

  @@id([a, b])
}
`;

let graph = parsePrismaSchema([schema]);

describe('parsePrismaSchema', () => {
  it('reads ids, scalars and relations', () => {
    expect(graph.Pair!.idFields).toEqual(['a', 'b']);
    expect(graph.Message!.relations[0]).toEqual({
      field: 'session',
      target: 'Session',
      fields: ['sessionOid'],
      references: ['oid'],
      optional: false,
      onDelete: 'Cascade'
    });
    expect(graph.Instance!.scalars.map(s => s.name)).toContain('status');
  });
});

describe('parsePrismaSchema ignored models', () => {
  it('leaves out models marked @@ignore, which have no client delegate', () => {
    let parsed = parsePrismaSchema([
      `model Legacy {
  oid BigInt @id
  instanceOid BigInt
  @@ignore
}

model Live {
  oid BigInt @id
  instanceOid BigInt
}`
    ]);
    expect(Object.keys(parsed)).toEqual(['Live']);
  });
});

describe('createPurgePlan', () => {
  it('orders leaves first, skips the root and unrelated models, honours retain', () => {
    let plan = createPurgePlan({
      graph,
      rootModel: 'Organization',
      scopeFields: ['organizationOid'],
      rules: { Ledger: { retain: true } }
    });

    let deletes = plan.steps.filter(s => s.kind === 'delete').map(s => s.model);
    expect(deletes).not.toContain('Organization');
    expect(deletes).not.toContain('User');
    expect(deletes).not.toContain('Ledger');
    expect(deletes).not.toContain('Bookmark');
    expect(deletes.indexOf('Message')).toBeLessThan(deletes.indexOf('Session'));
    expect(deletes.indexOf('Session')).toBeLessThan(deletes.indexOf('Instance'));
    expect(plan.retained).toEqual(['Ledger']);

    let nullify = plan.steps.find(s => s.kind === 'nullify');
    expect(nullify).toMatchObject({ model: 'Bookmark', fields: ['sessionOid'] });
    expect(plan.steps.indexOf(nullify!)).toBeLessThan(
      plan.steps.findIndex(s => s.kind === 'delete' && s.model === 'Session')
    );
  });

  it('builds relation filters for transitively owned models', () => {
    let plan = createPurgePlan({
      graph,
      rootModel: 'Organization',
      scopeFields: ['organizationOid']
    });

    let message = plan.steps.find(s => s.model === 'Message')!;
    expect(message.where(7n)).toEqual({
      session: { is: { instance: { is: { organizationOid: 7n } } } }
    });
  });

  it('rejects rules for unknown models', () => {
    expect(() =>
      createPurgePlan({
        graph,
        rootModel: 'Instance',
        scopeFields: ['instanceOid'],
        rules: { Nope: { retain: true } }
      })
    ).toThrow(/unknown model/);
  });
});

describe('runPurgePage', () => {
  it('deletes in chunks and advances the cursor', async () => {
    let plan = createPurgePlan({
      graph,
      rootModel: 'Instance',
      scopeFields: ['instanceOid']
    });

    let tables: Record<string, { oid: bigint }[]> = {
      message: [{ oid: 1n }, { oid: 2n }],
      session: [{ oid: 3n }]
    };
    let delegate = (name: string) => ({
      findMany: vi.fn(async () => tables[name] ?? []),
      deleteMany: vi.fn(async () => {
        let count = tables[name]?.length ?? 0;
        tables[name] = [];
        return { count };
      }),
      updateMany: vi.fn(async () => ({ count: 0 }))
    });
    let client = Object.fromEntries(
      ['message', 'session', 'bookmark', 'user', 'pair'].map(name => [name, delegate(name)])
    );

    let cursor = undefined;
    let deleted = 0;
    for (let i = 0; i < 20; i++) {
      let result = await runPurgePage({ client, plan, rootOid: 1n, cursor });
      deleted += result.deleted;
      cursor = result.cursor;
      if (!result.hasMore) break;
    }

    expect(deleted).toBe(3);
    expect(tables.message).toEqual([]);
    expect(tables.session).toEqual([]);
  });

  it.each([undefined, null, 0n, -1n, 1, '1'])('refuses root oid %s', async rootOid => {
    let plan = createPurgePlan({ graph, rootModel: 'Instance', scopeFields: ['instanceOid'] });
    let findMany = vi.fn(async () => []);
    let client = { message: { findMany, deleteMany: vi.fn(), updateMany: vi.fn() } };

    await expect(
      runPurgePage({ client, plan, rootOid: rootOid as unknown as bigint })
    ).rejects.toThrow(/valid root oid/);
    expect(findMany).not.toHaveBeenCalled();
  });
});
