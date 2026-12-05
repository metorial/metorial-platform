import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@metorial/cron', () => ({
  createCron: vi.fn((_config, handler) => ({ handler }))
}));

vi.mock('@metorial/db', () => ({
  db: { auditLog: { findMany: vi.fn(), updateMany: vi.fn() } }
}));

vi.mock('@metorial/queue', () => ({
  createQueue: vi.fn(config => ({
    name: config.name,
    add: vi.fn(),
    process: vi.fn(handler => ({ handler }))
  })),
  combineQueueProcessors: vi.fn(processors => processors),
  dailyPacedDelay: vi.fn(() => ({ delay: 1_000 }))
}));

import { db } from '@metorial/db';
import {
  AUDIT_LOG_SYSTEM_ACTOR_BACKFILL_BATCH_SIZE,
  systemActorBackfillQueue,
  systemActorBackfillQueueProcessor
} from './systemActorBackfill';

let run = (data: { cursor?: string } = {}) =>
  (systemActorBackfillQueueProcessor as any).handler(data);

describe('systemActorBackfill', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does nothing when no legacy rows remain', async () => {
    vi.mocked(db.auditLog.findMany).mockResolvedValue([]);

    await run();

    expect(db.auditLog.updateMany).not.toHaveBeenCalled();
    expect(systemActorBackfillQueue.add).not.toHaveBeenCalled();
  });

  it('rewrites legacy ids to their registry key, grouped per key', async () => {
    vi.mocked(db.auditLog.findMany).mockResolvedValue([
      { oid: 1n, actorId: 'subspace/managedProviderAuthCredentials' },
      { oid: 2n, actorId: 'admin/flags' },
      { oid: 3n, actorId: 'subspace/managedProviderAuthCredentials' }
    ] as any);

    await run();

    expect(db.auditLog.updateMany).toHaveBeenCalledWith({
      where: { oid: { in: [1n, 3n] }, actorType: 'system' },
      data: { actorId: 'managed_credentials_sync' }
    });
    expect(db.auditLog.updateMany).toHaveBeenCalledWith({
      where: { oid: { in: [2n] }, actorType: 'system' },
      data: { actorId: 'metorial_support' }
    });
    expect(systemActorBackfillQueue.add).not.toHaveBeenCalled();
  });

  it('re-enqueues from the last oid when the page was full', async () => {
    let logs = Array.from({ length: AUDIT_LOG_SYSTEM_ACTOR_BACKFILL_BATCH_SIZE }, (_, i) => ({
      oid: BigInt(i + 1),
      actorId: 'admin/portal'
    }));
    vi.mocked(db.auditLog.findMany).mockResolvedValue(logs as any);

    await run();

    expect(systemActorBackfillQueue.add).toHaveBeenCalledWith(
      { cursor: String(AUDIT_LOG_SYSTEM_ACTOR_BACKFILL_BATCH_SIZE) },
      { delay: 1_000 }
    );
  });
});
