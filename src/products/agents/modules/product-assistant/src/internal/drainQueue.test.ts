import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => {
  let state = {
    queued: [] as { oid: bigint; position: number; parts: unknown[] }[],
    activeRequest: false,
    lockKeys: [] as string[]
  };

  let chains = new Map<string, Promise<unknown>>();

  let createAssistantRequest = vi.fn(async (_: unknown) => {
    await new Promise(resolve => setTimeout(resolve, 5));
    state.activeRequest = true;
    return { id: 'req_1' };
  });

  return {
    state,
    chains,
    createAssistantRequest,
    publishConversationQueueChanged: vi.fn(async (_: string) => {}),
    restoreAssistantAccess: vi.fn(async (d: { claims: unknown }) => ({ restored: d.claims })),
    db: {
      productAssistantConversation: {
        findUnique: vi.fn(async () => ({
          oid: 1n,
          id: 'conv_1',
          project: { oid: 1n },
          instance: { oid: 1n }
        }))
      },
      productAssistantRequest: {
        findFirst: vi.fn(async () => (state.activeRequest ? { oid: 9n } : null))
      },
      productAssistantQueuedMessage: {
        findFirst: vi.fn(async () => {
          let [next] = [...state.queued].sort(
            (a, b) => a.position - b.position || Number(a.oid - b.oid)
          );
          return next ? { ...next, resourceActor: { oid: 1n }, model: null } : null;
        }),
        delete: vi.fn(async ({ where }: { where: { oid: bigint } }) => {
          state.queued = state.queued.filter(item => item.oid != where.oid);
        })
      }
    }
  };
});

vi.mock('@metorial/db', () => ({ db: mocks.db }));

vi.mock('@metorial/lock', () => ({
  createLock: () => ({
    usingLock: async <T>(key: string, fn: () => Promise<T>) => {
      mocks.state.lockKeys.push(key);
      let previous = mocks.chains.get(key) ?? Promise.resolve();
      let run = previous.then(fn, fn);
      mocks.chains.set(
        key,
        run.catch(() => {})
      );
      return run;
    }
  })
}));

vi.mock('../lib/definitions/access', () => ({
  restoreAssistantAccess: mocks.restoreAssistantAccess
}));

vi.mock('../lib/run/queueEvents', () => ({
  publishConversationQueueChanged: mocks.publishConversationQueueChanged
}));

vi.mock('../services/request', () => ({
  productAssistantRequestService: { createAssistantRequest: mocks.createAssistantRequest }
}));

let { drainConversationQueue } = await import('./drainQueue');

describe('drainConversationQueue', () => {
  beforeEach(() => {
    mocks.state.queued = [];
    mocks.state.activeRequest = false;
    mocks.state.lockKeys = [];
    mocks.chains.clear();
    vi.clearAllMocks();
  });

  it('locks per conversation and sends the oldest queued message first', async () => {
    mocks.state.queued = [
      { oid: 3n, position: 2, parts: [{ type: 'text', text: 'third' }] },
      { oid: 1n, position: 1, parts: [{ type: 'text', text: 'first' }] },
      { oid: 2n, position: 1, parts: [{ type: 'text', text: 'second' }] }
    ];

    await drainConversationQueue({ conversationOid: 1n });

    expect(mocks.state.lockKeys).toEqual(['1']);
    expect(mocks.createAssistantRequest).toHaveBeenCalledTimes(1);
    expect(mocks.createAssistantRequest.mock.calls[0]![0]).toMatchObject({
      input: { message: { parts: [{ type: 'text', text: 'first' }] } }
    });
    expect(mocks.state.queued.map(item => item.oid)).toEqual([3n, 2n]);
    expect(mocks.publishConversationQueueChanged).toHaveBeenCalledWith('conv_1');
  });

  it('restores the queued access claims and forwards the request context', async () => {
    mocks.state.queued = [
      {
        oid: 1n,
        position: 1,
        parts: [{ type: 'text', text: 'hi' }],
        access: { claims: 'member' },
        context: { page: '/servers' }
      } as (typeof mocks.state.queued)[number]
    ];

    await drainConversationQueue({ conversationOid: 1n });

    expect(mocks.createAssistantRequest.mock.calls[0]![0]).toMatchObject({
      access: { restored: { claims: 'member' } },
      input: { context: { page: '/servers' } }
    });
  });

  it('does nothing while a request is still running or waiting for the user', async () => {
    mocks.state.activeRequest = true;
    mocks.state.queued = [{ oid: 1n, position: 1, parts: [] }];

    let result = await drainConversationQueue({ conversationOid: 1n });

    expect(result).toBeNull();
    expect(mocks.createAssistantRequest).not.toHaveBeenCalled();
    expect(mocks.state.queued).toHaveLength(1);
  });

  it('returns null when the queue is empty', async () => {
    expect(await drainConversationQueue({ conversationOid: 1n })).toBeNull();
    expect(mocks.createAssistantRequest).not.toHaveBeenCalled();
  });

  it('starts exactly one request when drains race', async () => {
    mocks.state.queued = [
      { oid: 1n, position: 1, parts: [] },
      { oid: 2n, position: 2, parts: [] }
    ];

    let results = await Promise.all([
      drainConversationQueue({ conversationOid: 1n }),
      drainConversationQueue({ conversationOid: 1n }),
      drainConversationQueue({ conversationOid: 1n })
    ]);

    expect(mocks.createAssistantRequest).toHaveBeenCalledTimes(1);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(mocks.state.queued.map(item => item.oid)).toEqual([2n]);
  });

  it('still announces the queue change when starting the request fails', async () => {
    mocks.state.queued = [{ oid: 1n, position: 1, parts: [] }];
    mocks.createAssistantRequest.mockRejectedValueOnce(new Error('boom'));

    await expect(drainConversationQueue({ conversationOid: 1n })).rejects.toThrow('boom');
    expect(mocks.publishConversationQueueChanged).toHaveBeenCalledWith('conv_1');
  });
});
