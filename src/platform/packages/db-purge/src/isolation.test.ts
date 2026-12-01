import { describe, expect, it } from 'vitest';
import { CascadeOutOfScopeError, runPurgePage } from './executor';
import { parsePrismaSchema } from './graph';
import { createPurgePlan, type PurgePlan, type PurgeWhere } from './planner';
import { createFakeDatabase } from './test/fakeDatabase';

let schema = `
model Organization {
  oid BigInt @id
}

model Project {
  oid             BigInt       @id
  organizationOid BigInt
  organization    Organization @relation(fields: [organizationOid], references: [oid], onDelete: Cascade)
}

model Instance {
  oid             BigInt       @id
  organizationOid BigInt
  organization    Organization @relation(fields: [organizationOid], references: [oid], onDelete: Cascade)
  projectOid      BigInt
  project         Project      @relation(fields: [projectOid], references: [oid], onDelete: Cascade)
}

model Session {
  oid         BigInt   @id
  instanceOid BigInt
  instance    Instance @relation(fields: [instanceOid], references: [oid], onDelete: Cascade)
}

model Message {
  oid        BigInt  @id
  sessionOid BigInt
  session    Session @relation(fields: [sessionOid], references: [oid], onDelete: Cascade)
}

model SessionShare {
  oid         BigInt   @id
  sessionOid  BigInt
  session     Session  @relation(fields: [sessionOid], references: [oid], onDelete: Cascade)
  instanceOid BigInt
  instance    Instance @relation(fields: [instanceOid], references: [oid], onDelete: Cascade)
}

model File {
  oid             BigInt        @id
  organizationOid BigInt?
  organization    Organization? @relation(fields: [organizationOid], references: [oid], onDelete: Cascade)
  sessionOid      BigInt?
  session         Session?      @relation(fields: [sessionOid], references: [oid], onDelete: Cascade)
}

model FileLink {
  oid     BigInt @id
  fileOid BigInt
  file    File   @relation(fields: [fileOid], references: [oid], onDelete: Cascade)
}

model Bookmark {
  oid         BigInt   @id
  instanceOid BigInt
  instance    Instance @relation(fields: [instanceOid], references: [oid], onDelete: Cascade)
  sessionOid  BigInt?
  session     Session? @relation(fields: [sessionOid], references: [oid], onDelete: Restrict)
}

model User {
  oid            BigInt   @id
  lastSessionOid BigInt?
  lastSession    Session? @relation(fields: [lastSessionOid], references: [oid], onDelete: Restrict)
}
`;

let graph = parsePrismaSchema([schema]);

// Two organizations. Instance 100 is the one being purged; 101 is its sibling in the same
// organization and project, 200 belongs to another customer entirely.
let seed = () => ({
  Organization: [{ oid: 1n }, { oid: 2n }],
  Project: [
    { oid: 10n, organizationOid: 1n },
    { oid: 20n, organizationOid: 2n }
  ],
  Instance: [
    { oid: 100n, organizationOid: 1n, projectOid: 10n },
    { oid: 101n, organizationOid: 1n, projectOid: 10n },
    { oid: 200n, organizationOid: 2n, projectOid: 20n }
  ],
  Session: [
    { oid: 1000n, instanceOid: 100n },
    { oid: 1001n, instanceOid: 101n },
    { oid: 2000n, instanceOid: 200n }
  ],
  Message: [
    { oid: 1n, sessionOid: 1000n },
    { oid: 2n, sessionOid: 1001n },
    { oid: 3n, sessionOid: 2000n }
  ],
  SessionShare: [
    { oid: 1n, sessionOid: 1000n, instanceOid: 100n },
    { oid: 2n, sessionOid: 2000n, instanceOid: 200n }
  ],
  File: [
    { oid: 1n, organizationOid: 1n, sessionOid: 1000n },
    { oid: 2n, organizationOid: 1n, sessionOid: null },
    { oid: 3n, organizationOid: 2n, sessionOid: 2000n },
    { oid: 4n, organizationOid: null, sessionOid: null }
  ],
  FileLink: [
    { oid: 1n, fileOid: 1n },
    { oid: 3n, fileOid: 3n },
    { oid: 4n, fileOid: 4n }
  ],
  Bookmark: [
    { oid: 1n, instanceOid: 100n, sessionOid: 1000n },
    { oid: 2n, instanceOid: 200n, sessionOid: 2000n }
  ],
  User: [
    { oid: 1n, lastSessionOid: 1000n },
    { oid: 2n, lastSessionOid: 2000n }
  ]
});

type Fake = ReturnType<typeof createFakeDatabase>;

let instanceOwnership = (db: Fake): Record<string, PurgeWhere> => {
  let instance = (oid: bigint) => db.tables.Instance!.find(row => row.oid === oid);
  return {
    Instance: oid => ({ oid }),
    Project: oid => ({ oid: { in: [instance(oid)?.projectOid] } }),
    Organization: oid => ({ oid: { in: [instance(oid)?.organizationOid] } })
  };
};

let organizationOwnership: Record<string, PurgeWhere> = {
  Organization: oid => ({ oid }),
  Project: oid => ({ organizationOid: oid }),
  Instance: oid => ({ organizationOid: oid })
};

let instancePlan = (db: Fake, rules: Parameters<typeof createPurgePlan>[0]['rules'] = {}) =>
  createPurgePlan({
    graph,
    rootModel: 'Instance',
    scopeFields: ['instanceOid'],
    rules: { Organization: { retain: true }, Project: { retain: true }, ...rules },
    ownership: instanceOwnership(db)
  });

let organizationPlan = () =>
  createPurgePlan({
    graph,
    rootModel: 'Organization',
    scopeFields: ['organizationOid'],
    rules: { Project: { retain: true }, Instance: { retain: true } },
    ownership: organizationOwnership
  });

let purge = async (db: Fake, plan: PurgePlan, rootOid: bigint) => {
  let cursor = undefined;
  for (let page = 0; page < 100; page++) {
    let result = await runPurgePage({ client: db.client, plan, rootOid, cursor });
    cursor = result.cursor;
    if (!result.hasMore) return;
  }
  throw new Error('purge did not finish');
};

let snapshot = (db: Fake) =>
  JSON.parse(JSON.stringify(db.tables, (_k, v) => (typeof v === 'bigint' ? `${v}` : v)));

describe('purge isolation', () => {
  it('deletes only the purged instance and leaves its sibling, other tenants and global rows', async () => {
    let db = createFakeDatabase(graph, seed());

    await purge(db, instancePlan(db), 100n);

    expect(db.oids('Session')).toEqual([1001n, 2000n]);
    expect(db.oids('Message')).toEqual([2n, 3n]);
    expect(db.oids('SessionShare')).toEqual([2n]);
    expect(db.oids('File')).toEqual([2n, 3n, 4n]);
    expect(db.oids('FileLink')).toEqual([3n, 4n]);
    expect(db.oids('Bookmark')).toEqual([2n]);
    expect(db.oids('Instance')).toEqual([100n, 101n, 200n]);
    expect(db.tables.User).toEqual([
      { oid: 1n, lastSessionOid: null },
      { oid: 2n, lastSessionOid: 2000n }
    ]);
  });

  it('deletes a whole organization and nothing that belongs to another one', async () => {
    let db = createFakeDatabase(graph, seed());

    await purge(db, organizationPlan(), 1n);

    expect(db.oids('Session')).toEqual([2000n]);
    expect(db.oids('Message')).toEqual([3n]);
    expect(db.oids('SessionShare')).toEqual([2n]);
    expect(db.oids('File')).toEqual([3n, 4n]);
    expect(db.oids('FileLink')).toEqual([3n, 4n]);
    expect(db.oids('Bookmark')).toEqual([2n]);
    expect(db.oids('Organization')).toEqual([1n, 2n]);
    expect(db.tables.User!.map(user => user.lastSessionOid)).toEqual([null, 2000n]);
  });

  it('is a no-op for a root that has no data', async () => {
    let db = createFakeDatabase(graph, seed());
    let before = snapshot(db);

    await purge(db, instancePlan(db), 999n);

    expect(snapshot(db)).toEqual(before);
  });

  it('never selects a shared row whose tenant references are all empty', async () => {
    let db = createFakeDatabase(graph, {
      ...seed(),
      File: [{ oid: 5n, organizationOid: null, sessionOid: 1000n }]
    });
    let plan = instancePlan(db);
    let fileStep = plan.steps.find(step => step.kind === 'delete' && step.model === 'File')!;

    expect(await db.client.file!.findMany({ where: fileStep.where(100n) })).toEqual([]);
  });

  it('never selects a row that points at another tenant, or anything hanging off it', async () => {
    let db = createFakeDatabase(graph, {
      ...seed(),
      File: [{ oid: 6n, organizationOid: 2n, sessionOid: 1000n }],
      FileLink: [{ oid: 6n, fileOid: 6n }]
    });
    let plan = instancePlan(db);
    let where = (model: string) =>
      plan.steps.find(step => step.kind === 'delete' && step.model === model)!.where(100n);

    expect(await db.client.file!.findMany({ where: where('File') })).toEqual([]);
    expect(await db.client.fileLink!.findMany({ where: where('FileLink') })).toEqual([]);
  });

  it.each([
    [
      "another tenant's row that cascades from a purged row",
      { SessionShare: [{ oid: 9n, sessionOid: 1000n, instanceOid: 200n }] },
      'SessionShare',
      9n
    ],
    [
      'a shared row (no tenant) that cascades from a purged row',
      { File: [{ oid: 9n, organizationOid: null, sessionOid: 1000n }] },
      'File',
      9n
    ],
    [
      "another organization's file that cascades from a purged row",
      { File: [{ oid: 9n, organizationOid: 2n, sessionOid: 1000n }] },
      'File',
      9n
    ]
  ])('refuses to cascade into %s', async (_name, extra, model, oid) => {
    let base = seed() as Record<string, Record<string, unknown>[]>;
    let fixture = Object.fromEntries(
      Object.entries(base).map(([name, rows]) => [
        name,
        [...rows, ...((extra as Record<string, Record<string, unknown>[]>)[name] ?? [])]
      ])
    );
    let db = createFakeDatabase(graph, fixture);

    await expect(purge(db, instancePlan(db), 100n)).rejects.toBeInstanceOf(
      CascadeOutOfScopeError
    );

    expect(db.oids(model)).toContain(oid);
    expect(db.oids('Session')).toContain(1000n);
    expect(db.oids('Session')).toEqual(expect.arrayContaining([1001n, 2000n]));
  });

  it("stops on another tenant's restricting reference instead of rewriting it", async () => {
    let db = createFakeDatabase(graph, {
      ...seed(),
      Bookmark: [{ oid: 9n, instanceOid: 200n, sessionOid: 1000n }]
    });

    await expect(purge(db, instancePlan(db), 100n)).rejects.toThrow(/foreign key violation/);

    expect(db.tables.Bookmark).toEqual([{ oid: 9n, instanceOid: 200n, sessionOid: 1000n }]);
    expect(db.oids('Session')).toContain(1000n);
  });

  it('refuses to cascade into a retained model', async () => {
    let db = createFakeDatabase(graph, seed());

    await expect(
      purge(db, instancePlan(db, { File: { retain: true } }), 100n)
    ).rejects.toBeInstanceOf(CascadeOutOfScopeError);

    expect(db.oids('File')).toEqual([1n, 2n, 3n, 4n]);
    expect(db.oids('Session')).toContain(1000n);
  });

  it('attaches a cascade guard for every cascading relation into a deleted model', () => {
    let db = createFakeDatabase(graph, seed());
    let session = instancePlan(db).steps.find(
      step => step.kind === 'delete' && step.model === 'Session'
    );

    expect(
      session?.kind === 'delete' &&
        session.cascadeGuards.map(guard => `${guard.model}.${guard.field}`).sort()
    ).toEqual(['File.session', 'Message.session', 'SessionShare.session']);
  });

  it('rejects a plan where a retained model would be cascade-deleted', () => {
    let db = createFakeDatabase(graph, seed());
    expect(() => instancePlan(db, { SessionShare: { retain: true } })).toThrow(
      /retained SessionShare.session would be cascade-deleted with Session/
    );
  });

  it('rejects ownership for unknown models', () => {
    expect(() =>
      createPurgePlan({
        graph,
        rootModel: 'Instance',
        scopeFields: ['instanceOid'],
        ownership: { Nope: oid => ({ oid }) }
      })
    ).toThrow(/unknown model/);
  });
});
