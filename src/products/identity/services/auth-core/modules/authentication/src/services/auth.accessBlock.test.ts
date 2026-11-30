import { beforeEach, describe, expect, it, vi } from 'vitest';

let { db, deviceService, emails, userService } = vi.hoisted(() => ({
  db: {
    accessBlock: { findFirst: vi.fn() },
    accountDomain: { findUnique: vi.fn() },
    app: { findUnique: vi.fn() },
    authIntent: { create: vi.fn() },
    authIntentStep: { create: vi.fn() },
    authIntentCode: { create: vi.fn() },
    ssoConnection: { findMany: vi.fn() },
    user: { findFirst: vi.fn() },
    userPassword: { findUnique: vi.fn() }
  },
  deviceService: { checkIfUserIsLoggedIn: vi.fn() },
  emails: { send: vi.fn() },
  userService: { findByEmailSafe: vi.fn(), linkToAccount: vi.fn() }
}));

vi.mock('@mtsrc/auth-core-module-user/src/services/userTwoFactor', () => ({
  userTwoFactorService: {
    afterPrimary: vi.fn(async () => true),
    assertVerified: vi.fn(async () => undefined)
  }
}));
vi.mock('@lowerdeck/service', () => ({
  Service: {
    create: vi.fn((_name: string, factory: () => unknown) => ({
      build: () => factory()
    }))
  }
}));
vi.mock('@mtsrc/auth-core-db/src/db', () => ({
  db,
  withTransaction: async (cb: (tdb: unknown) => Promise<unknown>) => await cb(db)
}));
vi.mock('@mtsrc/auth-core-db/src/id', () => ({
  getId: () => ({ oid: 1n, id: 'id_1' })
}));
vi.mock('@mtsrc/auth-core-email/src/authCode', () => ({ sendAuthCodeEmail: emails }));
vi.mock('@mtsrc/auth-core-email/src/successfulLogin', () => ({
  successfulLoginVerification: { send: vi.fn() }
}));
vi.mock('@mtsrc/auth-core-module-sync', () => ({ markAresUserChanged: vi.fn() }));
vi.mock('@mtsrc/auth-core-module-app/src/services/accessGroup', () => ({
  accessGroupService: { checkAppAccess: vi.fn(async () => true) }
}));
vi.mock('@mtsrc/auth-core-module-audit/src/services/auditLog', () => ({
  auditLogService: { log: vi.fn() }
}));
vi.mock('./authBlock', () => ({ authBlockService: { registerBlock: vi.fn() } }));
vi.mock('@mtsrc/auth-core-module-session/src/services/device', () => ({ deviceService }));
vi.mock('@mtsrc/auth-core-module-account/src/services/domainPolicy', () => ({
  ssoDomainPolicyService: {},
  registeredDomainPolicyService: { assertSignupAllowed: vi.fn(async () => undefined) }
}));
vi.mock('@mtsrc/auth-core-module-user/src/services/user', () => ({ userService }));

import { authService } from './auth';

let app = { oid: 1n, disableEmailAuth: false } as any;
let device = { oid: 2n } as any;
let context = { ip: '1.2.3.4', ua: 'agent' };

let blocks: { kind: 'email' | 'domain'; value: string }[] = [];

let authWithEmail = (email: string) =>
  authService.authWithEmail({
    email,
    context,
    redirectUrl: 'https://example.com/callback',
    device,
    app
  });

describe('access blocks in authService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    blocks = [];
    db.accessBlock.findFirst.mockImplementation(async ({ where }: any) => {
      let conditions = where.AND[0].OR;
      let hit = blocks.some(block =>
        conditions.some(
          (c: any) =>
            c.kind == block.kind &&
            (typeof c.value == 'string'
              ? c.value == block.value
              : c.value.in.includes(block.value))
        )
      );
      return hit ? { oid: 1n } : null;
    });
    db.accountDomain.findUnique.mockResolvedValue(null);
    db.app.findUnique.mockResolvedValue(app);
    db.ssoConnection.findMany.mockResolvedValue([]);
    db.user.findFirst.mockResolvedValue(null);
    db.userPassword.findUnique.mockResolvedValue(null);
    db.authIntent.create.mockImplementation(async ({ data }: any) => ({ ...data, oid: 6n }));
    db.authIntentStep.create.mockImplementation(async ({ data }: any) => ({
      ...data,
      oid: 7n
    }));
    db.authIntentCode.create.mockImplementation(async ({ data }: any) => ({
      ...data,
      oid: 9n
    }));
    deviceService.checkIfUserIsLoggedIn.mockResolvedValue(false);
    userService.findByEmailSafe.mockResolvedValue(null);
  });

  it('sends the code for an unblocked new email', async () => {
    let res = await authWithEmail('new@example.com');

    expect(res).toMatchObject({ type: 'auth_intent' });
    expect(emails.send).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      'a blocked email',
      { kind: 'email' as const, value: 'new@example.com' },
      'new@example.com'
    ],
    [
      'a plus-addressed variant of a blocked email',
      { kind: 'email' as const, value: 'new@example.com' },
      'New+spam@example.com'
    ],
    ['a blocked domain', { kind: 'domain' as const, value: 'example.com' }, 'new@example.com'],
    [
      'a subdomain of a blocked domain',
      { kind: 'domain' as const, value: 'example.com' },
      'new@mail.eu.example.com'
    ]
  ])('takes the silent path for a new user on %s', async (_name, block, email) => {
    blocks.push(block);

    let res = await authWithEmail(email);

    expect(res).toMatchObject({ type: 'auth_intent' });
    expect(db.authIntent.create).toHaveBeenCalledTimes(1);
    expect(db.authIntentStep.create).toHaveBeenCalledTimes(1);
    expect(db.authIntentCode.create).toHaveBeenCalledTimes(1);
    expect(emails.send).not.toHaveBeenCalled();
  });

  it('does not match a block on a sibling domain', async () => {
    blocks.push({ kind: 'domain', value: 'example.com' });

    await authWithEmail('new@notexample.com');

    expect(emails.send).toHaveBeenCalledTimes(1);
  });

  it('never verifies a code for a blocked email', async () => {
    blocks.push({ kind: 'domain', value: 'example.com' });
    (db as any).authIntent.findUnique = vi.fn(async () => ({
      oid: 6n,
      appOid: app.oid,
      identifier: 'new@example.com',
      consumedAt: null,
      expiresAt: new Date(Date.now() + 60_000)
    }));
    (db as any).authIntentStep.count = vi.fn(async () => 0);
    (db as any).authIntentCode.findFirst = vi.fn(async () => ({ oid: 9n }));
    (db as any).authIntentVerificationAttempt = {
      create: vi.fn(),
      count: vi.fn(async () => 1)
    };
    (db as any).authIntentStep.update = vi.fn();

    await expect(
      authService.verifyAuthIntentStep({
        step: {
          oid: 7n,
          id: 'step_1',
          type: 'email_code',
          index: 0,
          email: 'new@example.com',
          authIntentOid: 6n,
          verifiedAt: null
        } as any,
        input: { type: 'email_code', code: '111111' }
      })
    ).rejects.toMatchObject({ data: { code: 'bad_request' } });
    expect((db as any).authIntentStep.update).not.toHaveBeenCalled();
  });

  it('rejects an existing banned user immediately', async () => {
    userService.findByEmailSafe.mockResolvedValue({
      oid: 8n,
      appOid: app.oid,
      email: 'user@example.com',
      status: 'banned'
    });

    await expect(authWithEmail('user@example.com')).rejects.toMatchObject({
      data: { code: 'account_disabled', status: 403 }
    });
    expect(db.authIntent.create).not.toHaveBeenCalled();
    expect(emails.send).not.toHaveBeenCalled();
  });

  it('rejects an existing user whose domain is blocked immediately', async () => {
    blocks.push({ kind: 'domain', value: 'example.com' });
    userService.findByEmailSafe.mockResolvedValue({
      oid: 8n,
      appOid: app.oid,
      email: 'user@sub.example.com',
      status: 'active'
    });

    await expect(authWithEmail('user@sub.example.com')).rejects.toMatchObject({
      data: { code: 'account_disabled' }
    });
  });

  it('allows the existing user again once the block is removed', async () => {
    userService.findByEmailSafe.mockResolvedValue({
      oid: 8n,
      appOid: app.oid,
      email: 'user@example.com',
      status: 'active'
    });
    blocks.push({ kind: 'email', value: 'user@example.com' });
    await expect(authWithEmail('user@example.com')).rejects.toMatchObject({
      data: { code: 'account_disabled' }
    });

    blocks.length = 0;
    await expect(authWithEmail('user@example.com')).resolves.toMatchObject({
      type: 'auth_intent'
    });
  });

  it('refuses to create an auth attempt for a banned user', async () => {
    await expect(
      authService.createAuthAttempt({
        user: { oid: 8n, appOid: app.oid, email: 'user@example.com', status: 'banned' } as any,
        device,
        loginMethod: 'sso',
        redirectUrl: 'https://example.com/callback'
      })
    ).rejects.toMatchObject({ data: { code: 'account_disabled' } });
    expect(userService.linkToAccount).not.toHaveBeenCalled();
  });
});
