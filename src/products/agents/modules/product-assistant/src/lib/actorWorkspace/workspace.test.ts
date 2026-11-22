import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({ withTransaction: vi.fn() }));

vi.mock('@metorial/db', () => ({
  db: {},
  ID: { generateId: async (prefix: string) => `${prefix}_id` },
  withTransaction: mocks.withTransaction
}));

import { ActorAreaFs } from './areaFs';
import { CommitConflictError, type FileAreaRow, type FileAreaStore } from './areaStore';
import { createFileAreaSet } from './workspace';

let sha = (text: string) => createHash('sha256').update(text).digest('hex');

let createFakeStore = (initial: Record<string, string> = {}) => {
  let nextOid = 1n;
  let rows = new Map<string, FileAreaRow>();
  let calls = { update: 0, create: 0, remove: 0 };
  let failNextUpdates = 0;

  let put = (path: string, text: string, version = 1) => {
    let content = new TextEncoder().encode(text);
    let row = {
      oid: nextOid++,
      path,
      version,
      sha256: sha(text),
      byteSize: content.byteLength,
      content
    };
    rows.set(path, row);

    return row;
  };

  for (let [path, text] of Object.entries(initial)) put(path, text);

  let byOid = (oid: bigint) => [...rows.values()].find(row => row.oid == oid);

  let store: FileAreaStore = {
    list: async () => [...rows.values()],
    remove: async row => {
      calls.remove++;
      let existing = byOid(row.oid);
      if (!existing || existing.version != row.version) return 0;
      rows.delete(existing.path);

      return 1;
    },
    update: async (row, data) => {
      calls.update++;
      if (failNextUpdates > 0) {
        failNextUpdates--;

        return 0;
      }

      let existing = byOid(row.oid);
      if (!existing || existing.version != row.version) return 0;
      rows.set(existing.path, { ...existing, ...data, version: existing.version + 1 });

      return 1;
    },
    create: async data => {
      calls.create++;
      if (rows.has(data.path)) throw new CommitConflictError();

      return put(data.path, new TextDecoder().decode(data.content));
    }
  };

  return {
    store,
    rows,
    calls,
    put,
    failUpdates: (count: number) => {
      failNextUpdates = count;
    },
    text: (path: string) =>
      rows.has(path) ? new TextDecoder().decode(rows.get(path)!.content) : undefined
  };
};

let limits = { maxFileBytes: 1024, maxBytes: 4096, maxFiles: 3 };

describe('createFileAreaSet', () => {
  beforeEach(() => {
    mocks.withTransaction.mockReset();
    mocks.withTransaction.mockImplementation(async (callback: (db: object) => unknown) =>
      callback({})
    );
  });

  let build = async (
    scratch = createFakeStore(),
    project = createFakeStore(),
    scratchLimits = limits
  ) => {
    let set = await createFileAreaSet({
      workspace: { label: 'workspace', limits: scratchLimits, store: scratch.store },
      projectMemories: { label: 'project memories', limits, store: project.store }
    });

    return { ...set, scratch, project };
  };

  it('loads stored rows into each area filesystem', async () => {
    let { filesystems } = await build(
      createFakeStore({ '/a.md': 'one' }),
      createFakeStore({ '/MEMORY.md': 'index', '/notes/b.md': 'two' })
    );

    expect(await filesystems.workspace.readFile('/a.md')).toBe('one');
    expect((await filesystems.projectMemories.listFilePaths()).sort()).toEqual([
      '/MEMORY.md',
      '/notes/b.md'
    ]);
  });

  it('creates, updates and deletes across every area in one transaction', async () => {
    let scratch = createFakeStore({ '/old.md': 'old', '/keep.md': 'keep' });
    let project = createFakeStore({ '/MEMORY.md': 'index' });
    let { filesystems, commit } = await build(scratch, project);

    await filesystems.workspace.writeFile('/new.md', 'new');
    await filesystems.workspace.rm('/old.md');
    await filesystems.projectMemories.writeFile('/MEMORY.md', 'index v2');

    let { warnings } = await commit();

    expect(warnings).toEqual([]);
    expect(scratch.text('/new.md')).toBe('new');
    expect(scratch.text('/old.md')).toBeUndefined();
    expect(scratch.text('/keep.md')).toBe('keep');
    expect(project.text('/MEMORY.md')).toBe('index v2');
    expect(project.rows.get('/MEMORY.md')!.version).toBe(2);
    expect(mocks.withTransaction).toHaveBeenCalledTimes(1);
  });

  it('does not write unchanged files', async () => {
    let scratch = createFakeStore({ '/a.md': 'one' });
    let { commit } = await build(scratch);

    await commit();

    expect(scratch.calls).toEqual({ update: 0, create: 0, remove: 0 });
  });

  it('tracks versions so a second commit of the same session still updates', async () => {
    let scratch = createFakeStore({ '/a.md': 'one' });
    let { filesystems, commit } = await build(scratch);

    await filesystems.workspace.writeFile('/a.md', 'two');
    await commit();
    await filesystems.workspace.writeFile('/a.md', 'three');
    let { warnings } = await commit();

    expect(warnings).toEqual([]);
    expect(scratch.text('/a.md')).toBe('three');
    expect(scratch.rows.get('/a.md')!.version).toBe(3);
  });

  describe('warnings', () => {
    it('warns when a file was changed elsewhere and the session overwrote it', async () => {
      let scratch = createFakeStore({ '/a.md': 'one' });
      let { filesystems, commit } = await build(scratch);

      scratch.put('/a.md', 'elsewhere', 2);
      await filesystems.workspace.writeFile('/a.md', 'mine');

      let { warnings } = await commit();

      expect(warnings).toEqual([
        "workspace file '/a.md' was changed in another conversation, your version replaced it"
      ]);
      expect(scratch.text('/a.md')).toBe('mine');
    });

    it('warns when a file was created elsewhere in the meantime', async () => {
      let scratch = createFakeStore();
      let { filesystems, commit } = await build(scratch);

      scratch.put('/a.md', 'elsewhere');
      await filesystems.workspace.writeFile('/a.md', 'mine');

      let { warnings } = await commit();

      expect(warnings).toEqual([
        "workspace file '/a.md' was created in another conversation, your version replaced it"
      ]);
    });

    it('warns when a file was deleted elsewhere and the session restored it', async () => {
      let scratch = createFakeStore({ '/a.md': 'one' });
      let { filesystems, commit } = await build(scratch);

      scratch.rows.delete('/a.md');
      await filesystems.workspace.writeFile('/a.md', 'mine');

      let { warnings } = await commit();

      expect(warnings).toEqual([
        "workspace file '/a.md' was deleted in another conversation, your version restored it"
      ]);
      expect(scratch.text('/a.md')).toBe('mine');
    });

    it('warns when the session deleted a file that was changed elsewhere', async () => {
      let scratch = createFakeStore({ '/a.md': 'one' });
      let { filesystems, commit } = await build(scratch);

      scratch.put('/a.md', 'elsewhere', 2);
      await filesystems.workspace.rm('/a.md');

      let { warnings } = await commit();

      expect(warnings).toEqual([
        "workspace file '/a.md' was changed in another conversation, your deletion removed it"
      ]);
      expect(scratch.text('/a.md')).toBeUndefined();
    });

    it('labels warnings with the area they belong to', async () => {
      let project = createFakeStore({ '/a.md': 'one' });
      let { filesystems, commit } = await build(createFakeStore(), project);

      project.put('/a.md', 'elsewhere', 2);
      await filesystems.projectMemories.writeFile('/a.md', 'mine');

      let { warnings } = await commit();

      expect(warnings[0]).toMatch(/^project memories file '\/a\.md'/);
    });
  });

  describe('limits', () => {
    it('skips files that do not fit the stored area and warns', async () => {
      let scratch = createFakeStore({ '/a.md': 'a', '/b.md': 'b' });
      let { filesystems, commit } = await build(scratch);

      scratch.put('/c.md', 'c');
      scratch.put('/d.md', 'd');
      await filesystems.workspace.writeFile('/late.md', 'late');

      let { warnings } = await commit();

      expect(warnings).toEqual([
        "workspace file '/late.md' was not saved because the workspace area is full"
      ]);
      expect(scratch.text('/late.md')).toBeUndefined();
    });

    it('enforces the area byte limit when rows from other conversations fill it', async () => {
      let scratch = createFakeStore({ '/a.md': 'a' });
      let { filesystems, commit } = await build(scratch, undefined, {
        ...limits,
        maxBytes: 10
      });

      scratch.put('/other.md', 'x'.repeat(9));
      await filesystems.workspace.writeFile('/mine.md', 'yy');

      let { warnings } = await commit();

      expect(warnings).toHaveLength(1);
      expect(warnings[0]).toMatch(/area is full/);
    });

    it('applies each area its own filesystem limits', async () => {
      let { filesystems } = await build(createFakeStore(), createFakeStore(), {
        ...limits,
        maxFileBytes: 4
      });

      await expect(
        filesystems.workspace.writeFile('/big.md', 'toolong')
      ).rejects.toMatchObject({
        code: 'EFBIG'
      });
      await filesystems.projectMemories.writeFile('/big.md', 'toolong');
      expect(filesystems.workspace).toBeInstanceOf(ActorAreaFs);
    });
  });

  describe('conflicts', () => {
    it('retries when an update loses the version race and succeeds', async () => {
      let scratch = createFakeStore({ '/a.md': 'one' });
      let { filesystems, commit } = await build(scratch);

      await filesystems.workspace.writeFile('/a.md', 'two');
      scratch.failUpdates(1);

      let { warnings } = await commit();

      expect(warnings).toEqual([]);
      expect(scratch.text('/a.md')).toBe('two');
      expect(scratch.calls.update).toBe(2);
      expect(mocks.withTransaction).toHaveBeenCalledTimes(2);
    });

    it('gives up after three attempts', async () => {
      let scratch = createFakeStore({ '/a.md': 'one' });
      let { filesystems, commit } = await build(scratch);

      await filesystems.workspace.writeFile('/a.md', 'two');
      scratch.failUpdates(10);

      await expect(commit()).rejects.toBeInstanceOf(CommitConflictError);
      expect(mocks.withTransaction).toHaveBeenCalledTimes(3);
    });

    it('does not retry errors that are not conflicts', async () => {
      let scratch = createFakeStore({ '/a.md': 'one' });
      let { filesystems, commit } = await build(scratch);

      await filesystems.workspace.writeFile('/a.md', 'two');
      scratch.store.update = async () => {
        throw new Error('db down');
      };

      await expect(commit()).rejects.toThrow('db down');
      expect(mocks.withTransaction).toHaveBeenCalledTimes(1);
    });

    it('turns a unique violation on create into a retried conflict', async () => {
      let scratch = createFakeStore();
      let { filesystems, commit } = await build(scratch);

      await filesystems.workspace.writeFile('/a.md', 'mine');

      let originalList = scratch.store.list;
      let listCalls = 0;
      scratch.store.list = async () => {
        listCalls++;
        let result = await originalList();
        if (listCalls == 1) scratch.put('/a.md', 'raced');

        return result;
      };

      let { warnings } = await commit();

      expect(warnings).toEqual([
        "workspace file '/a.md' was created in another conversation, your version replaced it"
      ]);
      expect(scratch.text('/a.md')).toBe('mine');
    });

    it('serializes overlapping commits', async () => {
      let scratch = createFakeStore();
      let { filesystems, commit } = await build(scratch);

      await filesystems.workspace.writeFile('/a.md', 'one');
      let first = commit();
      await filesystems.workspace.writeFile('/a.md', 'two');
      let second = commit();

      await Promise.all([first, second]);

      expect(scratch.text('/a.md')).toBe('two');
    });
  });
});
