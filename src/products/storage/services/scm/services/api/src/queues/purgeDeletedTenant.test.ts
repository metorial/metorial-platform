import { beforeEach, describe, expect, it, vi } from 'vitest';

let mocks = vi.hoisted(() => ({
  db: {
    scmRepositoryWebhook: { findMany: vi.fn(), deleteMany: vi.fn() }
  },
  deleteWebhook: vi.fn(),
  isRetryable: vi.fn(),
  discardNebulaSecrets: vi.fn()
}));

vi.mock('../db', () => ({ db: mocks.db }));
vi.mock('../env', () => ({ env: { service: { REDIS_URL: 'unused' } } }));
vi.mock('../lib/codeWorkspace', () => ({ codeBucketClient: {} }));
vi.mock('../lib/scmCredentials', () => ({
  discardNebulaSecrets: mocks.discardNebulaSecrets,
  discardBackendSecrets: vi.fn()
}));
vi.mock('../lib/scmProviderError', () => ({ isRetryableScmProviderError: mocks.isRetryable }));
vi.mock('../lib/scmRepositoryWebhook', () => ({
  deleteProviderRepositoryWebhook: mocks.deleteWebhook
}));
vi.mock('@lowerdeck/retention-runner', async importOriginal => ({
  ...(await importOriginal<typeof import('@lowerdeck/retention-runner')>()),
  createPhasedJob: () => ({ processor: {}, start: vi.fn() })
}));

import { purgeDeletedTenantPhases } from './purgeDeletedTenant';

let tenant = { oid: 1n, id: 'ori_1', identifier: 'mte-pro-1' } as any;

let webhook = (oid: bigint) => ({
  oid,
  id: `wh_${oid}`,
  externalId: `${oid}`,
  signingSecretNebulaSecretId: `sec_${oid}`,
  repo: { provider: 'github' }
});

let deregister = purgeDeletedTenantPhases.find(p => p.name === 'repoWebhooks')!.run;

describe('SCM tenant purge', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('deregisters webhooks at the provider before anything else is deleted', async () => {
    expect(purgeDeletedTenantPhases[0]!.name).toBe('repoWebhooks');
    expect(purgeDeletedTenantPhases.at(-1)!.name).toBe('backends');

    mocks.db.scmRepositoryWebhook.findMany.mockResolvedValue([webhook(1n), webhook(2n)]);
    mocks.deleteWebhook
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(Object.assign(new Error('Not Found'), { status: 404 }));
    mocks.isRetryable.mockReturnValue(false);

    await expect(deregister(tenant)).resolves.toMatchObject({ deleted: 2, hasMore: false });

    expect(mocks.deleteWebhook).toHaveBeenCalledTimes(2);
    expect(mocks.discardNebulaSecrets).toHaveBeenCalledWith({
      tenantOid: 1n,
      nebulaSecretIds: ['sec_1', 'sec_2']
    });
    expect(mocks.db.scmRepositoryWebhook.deleteMany).toHaveBeenCalledWith({
      where: { oid: { in: [1n, 2n] } }
    });
  });

  it('keeps the webhook rows when the provider fails transiently', async () => {
    mocks.db.scmRepositoryWebhook.findMany.mockResolvedValue([webhook(1n)]);
    mocks.deleteWebhook.mockRejectedValue(new Error('rate limited'));
    mocks.isRetryable.mockReturnValue(true);

    await expect(deregister(tenant)).rejects.toThrow('rate limited');
    expect(mocks.db.scmRepositoryWebhook.deleteMany).not.toHaveBeenCalled();
  });
});
