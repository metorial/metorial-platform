import { beforeEach, describe, expect, it, vi } from 'vitest';

let { db, markAresUserChanged, clearByTag } = vi.hoisted(() => ({
  db: {
    user: { findUnique: vi.fn(), update: vi.fn() },
    authDeviceUserSession: { updateMany: vi.fn() }
  },
  markAresUserChanged: vi.fn(),
  clearByTag: vi.fn()
}));

vi.mock('@lowerdeck/service', () => ({
  Service: {
    create: vi.fn((_name: string, factory: () => unknown) => ({
      build: () => factory()
    }))
  }
}));
vi.mock('@lowerdeck/cache', () => ({
  createCachedFunction: () => Object.assign(vi.fn(), { clear: vi.fn(), clearByTag })
}));
vi.mock('@mtsrc/auth-core-db/src/db', () => ({ db }));
vi.mock('../env', () => ({ env: { service: { REDIS_URL: 'redis://localhost:6379' } } }));
vi.mock('@mtsrc/auth-core-db/src/id', () => ({ getId: vi.fn() }));
vi.mock('@mtsrc/auth-core-module-audit/src/services/auditLog', () => ({
  auditLogService: { log: vi.fn() }
}));
vi.mock('./device', () => ({ deviceService: {} }));
vi.mock('@mtsrc/auth-core-module-sync', () => ({ markAresUserChanged }));

import { sessionService } from './session';

describe('sessionService.setUserBanned', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.user.update.mockImplementation(async ({ data }: any) => ({
      oid: 1n,
      id: 'usr_1',
      ...data
    }));
  });

  it('bans an active user and revokes all of their sessions', async () => {
    db.user.findUnique.mockResolvedValue({ oid: 1n, id: 'usr_1', status: 'active' });

    let user = await sessionService.setUserBanned({ userId: 'usr_1', banned: true });

    expect(user.status).toBe('banned');
    expect(db.user.update).toHaveBeenCalledWith({
      where: { oid: 1n },
      data: { status: 'banned' }
    });
    expect(db.authDeviceUserSession.updateMany).toHaveBeenCalledWith({
      where: { userOid: 1n, loggedOutAt: null },
      data: { loggedOutAt: expect.any(Date), expiresAt: expect.any(Date) }
    });
    expect(markAresUserChanged).toHaveBeenCalledWith({ userId: 'usr_1' });
    expect(clearByTag).toHaveBeenCalledWith('usr_1');
  });

  it('restores a banned user to active without touching sessions', async () => {
    db.user.findUnique.mockResolvedValue({ oid: 1n, id: 'usr_1', status: 'banned' });

    let user = await sessionService.setUserBanned({ userId: 'usr_1', banned: false });

    expect(user.status).toBe('active');
    expect(db.authDeviceUserSession.updateMany).not.toHaveBeenCalled();
  });

  it('never touches deleted users', async () => {
    db.user.findUnique.mockResolvedValue({ oid: 1n, id: 'usr_1', status: 'deleted' });

    let user = await sessionService.setUserBanned({ userId: 'usr_1', banned: false });

    expect(user.status).toBe('deleted');
    expect(db.user.update).not.toHaveBeenCalled();
    expect(db.authDeviceUserSession.updateMany).not.toHaveBeenCalled();
  });
});
