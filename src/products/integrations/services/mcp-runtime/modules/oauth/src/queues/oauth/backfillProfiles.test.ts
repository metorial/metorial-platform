import { beforeEach, describe, expect, it, vi } from 'vitest';

let { queues, dbMock, upsertProfile, resolveIdTokenIdentity, startedChildren } = vi.hoisted(
  () => ({
    queues: {} as Record<string, any>,
    startedChildren: [] as unknown[],
    dbMock: {
      remoteOAuthConnectionAuthToken: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        updateMany: vi.fn()
      },
      remoteOAuthConnectionSetup: {
        updateMany: vi.fn()
      }
    },
    upsertProfile: vi.fn(),
    resolveIdTokenIdentity: vi.fn()
  })
);

vi.mock('@lowerdeck/queue', () => ({
  pacedDelay: () => ({ delay: 1000 }),
  combineQueueProcessors: (children: unknown[]) => ({
    start: async () => {
      startedChildren.push(...children);
      return { close: () => {} };
    }
  }),
  createQueue: (opts: { name: string; jobOpts?: unknown }) => {
    let queue = {
      opts,
      add: vi.fn(),
      addManyWithOps: vi.fn(),
      process: vi.fn((processor: unknown) => {
        queue.processor = processor;
        return { name: opts.name };
      }),
      processor: undefined as any
    };
    queues[opts.name] = queue;
    return queue;
  }
}));

vi.mock('@mtsrc/mcp-runtime-env', () => ({
  env: { service: { REDIS_URL: 'redis://localhost:6379' } }
}));

vi.mock('@mtsrc/mcp-runtime-db', () => ({
  db: dbMock,
  withTransaction: (cb: (db: unknown) => Promise<unknown>) => cb(dbMock)
}));

vi.mock('@mtsrc/mcp-runtime-network', () => ({
  createEgressContext: () => ({})
}));

vi.mock('@mtsrc/mcp-runtime-oauth-utils', () => ({ resolveIdTokenIdentity }));

vi.mock('../../services/oauth/remote/profile', () => ({
  remoteOAuthConnectionProfileService: { upsertProfile }
}));

import {
  backfillRemoteProfilesQueueProcessor,
  REMOTE_PROFILES_BACKFILL_RUN,
  startRemoteProfilesBackfill
} from './backfillProfiles';

let startQueue = () => queues['shut/rem-oaprof/backfill/start'];
let manyQueue = () => queues['shut/rem-oaprof/backfill/many'];
let singleQueue = () => queues['shut/rem-oaprof/backfill/single'];

let tokenIds = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: `tok_${String(from + i).padStart(5, '0')}`
  }));

let storedToken = (overrides: Record<string, unknown> = {}) => ({
  oid: 10n,
  id: 'tok_1',
  tenantOid: 2n,
  connectionOid: 3n,
  connectionProfileOid: null,
  idToken: 'header.payload.signature',
  createdAt: new Date('2025-01-01T00:00:00Z'),
  config: { config: { jwks_uri: 'https://idp.example.com/jwks' } },
  tenant: { oid: 2n },
  ...overrides
});

let identity = {
  source: 'id_token',
  sub: 'user-1',
  name: 'User',
  email: 'user@example.com',
  imageUrl: null,
  rawProfile: {}
};

beforeEach(() => {
  vi.clearAllMocks();
  startedChildren.length = 0;
  upsertProfile.mockResolvedValue({ oid: 99n });
});

describe('start', () => {
  it('starts each run once by keeping its completed start job', async () => {
    await startRemoteProfilesBackfill();

    expect(startQueue().opts.jobOpts).toMatchObject({ removeOnComplete: false });
    expect(startQueue().add).toHaveBeenCalledWith(
      { run: REMOTE_PROFILES_BACKFILL_RUN },
      { id: `rem-oaprof-${REMOTE_PROFILES_BACKFILL_RUN}` }
    );
  });

  it('starts a new run when asked for one', async () => {
    await startRemoteProfilesBackfill({ run: 'v2' });

    expect(startQueue().add).toHaveBeenCalledWith({ run: 'v2' }, { id: 'rem-oaprof-v2' });
  });

  it('kicks off the backfill when the worker boots', async () => {
    await backfillRemoteProfilesQueueProcessor.start();

    expect(startedChildren).toHaveLength(3);
    expect(startQueue().add).toHaveBeenCalledTimes(1);
  });

  it('does not fail the worker boot when the kickoff fails', async () => {
    startQueue().add.mockRejectedValueOnce(new Error('redis down'));
    let consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(backfillRemoteProfilesQueueProcessor.start()).resolves.toBeDefined();

    consoleError.mockRestore();
  });

  it('turns a start job into the first scan page', async () => {
    await startQueue().processor({ run: 'v1' });

    expect(manyQueue().add).toHaveBeenCalledWith(
      { run: 'v1' },
      { id: 'rem-oaprof-v1-scan-start' }
    );
  });
});

describe('scan', () => {
  it('fans out a full page and re-enqueues the next page after the cursor', async () => {
    let page = tokenIds(1, 500);
    dbMock.remoteOAuthConnectionAuthToken.findMany.mockResolvedValue(page);

    await manyQueue().processor({ run: 'v1' });

    let query = dbMock.remoteOAuthConnectionAuthToken.findMany.mock.calls[0]![0];
    expect(query).toMatchObject({
      where: { connectionProfileOid: null, idToken: { not: null }, id: undefined },
      orderBy: { id: 'asc' },
      take: 500,
      select: { id: true }
    });

    let fanned = singleQueue().addManyWithOps.mock.calls[0]![0];
    expect(fanned).toHaveLength(500);
    expect(fanned[0]).toEqual({
      data: { authTokenId: 'tok_00001' },
      opts: { id: 'rem-oaprof-v1-tok_00001' }
    });

    expect(manyQueue().add).toHaveBeenCalledWith(
      { run: 'v1', cursor: 'tok_00500' },
      { delay: 1000, id: 'rem-oaprof-v1-scan-tok_00500' }
    );
  });

  it('continues from the cursor it was given', async () => {
    dbMock.remoteOAuthConnectionAuthToken.findMany.mockResolvedValue([]);

    await manyQueue().processor({ run: 'v1', cursor: 'tok_00500' });

    expect(dbMock.remoteOAuthConnectionAuthToken.findMany.mock.calls[0]![0].where.id).toEqual({
      gt: 'tok_00500'
    });
  });

  it('stops after a short page', async () => {
    dbMock.remoteOAuthConnectionAuthToken.findMany.mockResolvedValue(tokenIds(501, 20));

    await manyQueue().processor({ run: 'v1', cursor: 'tok_00500' });

    expect(singleQueue().addManyWithOps).toHaveBeenCalledTimes(1);
    expect(manyQueue().add).not.toHaveBeenCalled();
  });

  it('stops on an empty page without queueing work', async () => {
    dbMock.remoteOAuthConnectionAuthToken.findMany.mockResolvedValue([]);

    await manyQueue().processor({ run: 'v1' });

    expect(singleQueue().addManyWithOps).not.toHaveBeenCalled();
    expect(manyQueue().add).not.toHaveBeenCalled();
  });

  it('walks the table once even when no token gains a profile', async () => {
    let table = tokenIds(1, 1200);
    dbMock.remoteOAuthConnectionAuthToken.findMany.mockImplementation(
      async ({ where, take }: any) =>
        table.filter(token => !where.id || token.id > where.id.gt).slice(0, take)
    );

    let job: { run: string; cursor?: string } | undefined = { run: 'v1' };
    let pages = 0;
    while (job && pages < 10) {
      manyQueue().add.mockClear();
      await manyQueue().processor(job);
      pages++;
      job = manyQueue().add.mock.calls[0]?.[0];
    }

    expect(pages).toBe(3);
    expect(
      singleQueue().addManyWithOps.mock.calls.flatMap(([items]: any) => items).length
    ).toBe(1200);
  });
});

describe('single', () => {
  it('links the token and setup to the resolved profile without overwriting', async () => {
    dbMock.remoteOAuthConnectionAuthToken.findUnique.mockResolvedValue(storedToken());
    resolveIdTokenIdentity.mockResolvedValue(identity);

    await singleQueue().processor({ authTokenId: 'tok_1' });

    expect(resolveIdTokenIdentity).toHaveBeenCalledWith(
      expect.objectContaining({
        jwksUri: 'https://idp.example.com/jwks',
        currentDate: new Date('2025-01-01T00:00:00Z')
      })
    );
    expect(upsertProfile).toHaveBeenCalledWith({
      connection: { oid: 3n, tenantOid: 2n },
      identity,
      keepExisting: true
    });
    expect(dbMock.remoteOAuthConnectionAuthToken.updateMany).toHaveBeenCalledWith({
      where: { oid: 10n, connectionProfileOid: null },
      data: { connectionProfileOid: 99n }
    });
    expect(dbMock.remoteOAuthConnectionSetup.updateMany).toHaveBeenCalledWith({
      where: { authTokenOid: 10n, profileOid: null },
      data: { profileOid: 99n }
    });
  });

  it('skips tokens that already have a profile', async () => {
    dbMock.remoteOAuthConnectionAuthToken.findUnique.mockResolvedValue(
      storedToken({ connectionProfileOid: 5n })
    );

    await singleQueue().processor({ authTokenId: 'tok_1' });

    expect(resolveIdTokenIdentity).not.toHaveBeenCalled();
    expect(upsertProfile).not.toHaveBeenCalled();
  });

  it('quietly skips tokens that were deleted', async () => {
    dbMock.remoteOAuthConnectionAuthToken.findUnique.mockResolvedValue(null);

    await expect(singleQueue().processor({ authTokenId: 'tok_1' })).resolves.toBeUndefined();
    expect(upsertProfile).not.toHaveBeenCalled();
  });

  it('leaves tokens whose id_token has no usable sub alone', async () => {
    dbMock.remoteOAuthConnectionAuthToken.findUnique.mockResolvedValue(storedToken());
    resolveIdTokenIdentity.mockResolvedValue(null);

    await singleQueue().processor({ authTokenId: 'tok_1' });

    expect(upsertProfile).not.toHaveBeenCalled();
    expect(dbMock.remoteOAuthConnectionAuthToken.updateMany).not.toHaveBeenCalled();
  });

  it('retries each token a bounded number of times', () => {
    expect(singleQueue().opts.jobOpts).toEqual({ attempts: 5 });
  });
});
