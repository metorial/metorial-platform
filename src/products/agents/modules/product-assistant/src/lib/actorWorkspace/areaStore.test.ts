import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({ withTransaction: vi.fn(), tx: {} as any }));

vi.mock('@metorial/db', () => ({
  db: {},
  ID: { generateId: async (prefix: string) => `${prefix}_id` },
  withTransaction: mocks.withTransaction
}));

import {
  CommitConflictError,
  createConversationScratchStore,
  createPersonalMemoryStore,
  createProjectAreaStore
} from './areaStore';

let write = {
  content: new Uint8Array([1, 2]),
  byteSize: 2,
  sha256: 'hash'
};

describe('file area stores', () => {
  beforeEach(() => {
    mocks.tx = {
      productAssistantScopedFile: {
        findMany: vi.fn().mockResolvedValue([]),
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        create: vi.fn().mockResolvedValue({})
      }
    };
    mocks.withTransaction.mockReset();
    mocks.withTransaction.mockImplementation(
      async (callback: (db: unknown) => unknown, options?: { ifExists?: boolean }) => {
        expect(options).toEqual({ ifExists: true });

        return callback(mocks.tx);
      }
    );
  });

  it('scopes personal memory to the actor', async () => {
    let store = createPersonalMemoryStore({ actor: { oid: 2n } });

    await store.list();
    await store.create({ ...write, path: '/MEMORY.md' });

    expect(mocks.tx.productAssistantScopedFile.findMany).toHaveBeenCalledWith({
      where: { area: 'personal_memories', scopeOid: 2n }
    });

    let data = mocks.tx.productAssistantScopedFile.create.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      area: 'personal_memories',
      scopeOid: 2n,
      resourceActorOid: 2n,
      path: '/MEMORY.md'
    });
    expect(data.conversationOid).toBeUndefined();
    expect(data.assistantProjectOid).toBeUndefined();
  });

  it('scopes conversation scratch to the conversation', async () => {
    let store = createConversationScratchStore({ conversation: { oid: 7n } });

    await store.list();
    await store.create({ ...write, path: '/a.md' });

    expect(mocks.tx.productAssistantScopedFile.findMany).toHaveBeenCalledWith({
      where: { area: 'conversation_workspace', scopeOid: 7n }
    });
    expect(mocks.tx.productAssistantScopedFile.create.mock.calls[0]![0].data).toMatchObject({
      area: 'conversation_workspace',
      scopeOid: 7n,
      conversationOid: 7n,
      path: '/a.md'
    });
  });

  it('scopes project areas to the project', async () => {
    let workspace = createProjectAreaStore({
      area: 'project_workspace',
      assistantProject: { oid: 9n }
    });
    let memories = createProjectAreaStore({
      area: 'project_memories',
      assistantProject: { oid: 9n }
    });

    await workspace.list();
    await memories.create({ ...write, path: '/MEMORY.md' });

    expect(mocks.tx.productAssistantScopedFile.findMany).toHaveBeenCalledWith({
      where: { area: 'project_workspace', scopeOid: 9n }
    });
    expect(mocks.tx.productAssistantScopedFile.create.mock.calls[0]![0].data).toMatchObject({
      area: 'project_memories',
      scopeOid: 9n,
      assistantProjectOid: 9n
    });
    expect(
      mocks.tx.productAssistantScopedFile.create.mock.calls[0]![0].data.conversationOid
    ).toBeUndefined();
  });

  it('guards updates and removals with the stored version', async () => {
    let store = createProjectAreaStore({
      area: 'project_workspace',
      assistantProject: { oid: 9n }
    });

    expect(await store.update({ oid: 3n, version: 4 }, write)).toBe(1);
    expect(await store.remove({ oid: 3n, version: 4 })).toBe(1);

    expect(mocks.tx.productAssistantScopedFile.updateMany.mock.calls[0]![0]).toMatchObject({
      where: { oid: 3n, version: 4 },
      data: { version: 5, byteSize: 2, sha256: 'hash' }
    });
    expect(mocks.tx.productAssistantScopedFile.deleteMany).toHaveBeenCalledWith({
      where: { oid: 3n, version: 4 }
    });
  });

  it('reports lost races as a zero count', async () => {
    mocks.tx.productAssistantScopedFile.updateMany.mockResolvedValue({ count: 0 });
    let store = createConversationScratchStore({ conversation: { oid: 7n } });

    expect(await store.update({ oid: 3n, version: 4 }, write)).toBe(0);
  });

  it('maps a unique violation on create to a commit conflict', async () => {
    mocks.tx.productAssistantScopedFile.create.mockRejectedValue({ code: 'P2002' });

    await expect(
      createConversationScratchStore({ conversation: { oid: 7n } }).create({
        ...write,
        path: '/a.md'
      })
    ).rejects.toBeInstanceOf(CommitConflictError);
    await expect(
      createPersonalMemoryStore({ actor: { oid: 2n } }).create({
        ...write,
        path: '/a.md'
      })
    ).rejects.toBeInstanceOf(CommitConflictError);
  });

  it('rethrows other create errors', async () => {
    mocks.tx.productAssistantScopedFile.create.mockRejectedValue(new Error('boom'));

    await expect(
      createConversationScratchStore({ conversation: { oid: 7n } }).create({
        ...write,
        path: '/a.md'
      })
    ).rejects.toThrow('boom');
  });
});
