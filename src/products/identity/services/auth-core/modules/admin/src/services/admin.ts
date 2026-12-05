import { goneError, notFoundError, ServiceError, unauthorizedError } from '@lowerdeck/error';
import { generatePlainId } from '@lowerdeck/id';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import { addHours } from 'date-fns';
import type { Admin, App, AppMode } from '@mtsrc/auth-core-db';
import { db, type TransactionDB, withTransaction } from '@mtsrc/auth-core-db';
import { getId, ID } from '@mtsrc/auth-core-db';
import type { Context } from '@mtsrc/auth-core-runtime';
import { normalizeRedirectDomains } from '@mtsrc/auth-core-security';
import { purgeDeletedAppJob } from '../queues/purgeDeletedApp';

let purgeRestartAfterMs = 6 * 60 * 60 * 1000;

export let appDeletedError = () =>
  new ServiceError(
    goneError({
      code: 'app_deleted',
      message: 'The app has been deleted and cannot be used or recreated.'
    })
  );

class AdminServiceImpl {
  async createAdminSession(d: { admin: Admin; context: Context }) {
    return await db.adminSession.create({
      data: {
        ...getId('adminSession'),
        clientSecret: generatePlainId(50),
        adminOid: d.admin.oid,
        expiresAt: addHours(new Date(), 1),
        ip: d.context.ip,
        ua: d.context.ua
      }
    });
  }

  async listUsers(d: { app: App; search?: string }) {
    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.user.findMany({
            ...opts,
            where: {
              appOid: d.app.oid,
              OR: d.search
                ? [
                    { userEmails: { some: { email: { contains: d.search } } } },
                    { name: { contains: d.search } },
                    { firstName: { contains: d.search } },
                    { lastName: { contains: d.search } }
                  ]
                : undefined
            },
            include: { userEmails: true }
          })
      )
    );
  }

  async getUser(d: { userId: string }) {
    let user = await db.user.findUnique({
      where: { id: d.userId },
      include: {
        userEmails: true,
        authDeviceUserSessions: {
          include: { device: true }
        },
        authAttempts: true
      }
    });
    if (!user) throw new ServiceError(notFoundError('user', d.userId));
    return user;
  }

  async listAdmins(d?: { search?: string }) {
    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.admin.findMany({
            ...opts,
            where: d?.search
              ? {
                  OR: [{ email: { contains: d.search } }, { name: { contains: d.search } }]
                }
              : undefined
          })
      )
    );
  }

  async authenticateAdmin(d: { clientSecret: string }) {
    let session = await db.adminSession.findUnique({
      where: { clientSecret: d.clientSecret },
      include: { admin: true }
    });
    if (!session || session.expiresAt < new Date()) {
      throw new ServiceError(unauthorizedError({ message: 'Invalid session' }));
    }

    return session.admin;
  }

  private async transferHorizonMode(db: TransactionDB, keepAppOid: bigint) {
    await db.app.updateMany({
      where: { mode: 'horizon', oid: { not: keepAppOid } },
      data: { mode: 'standard' }
    });
  }

  async createApp(d: {
    defaultRedirectUrl: string;
    slug?: string;
    redirectDomains?: string[];
    isSessionless?: boolean;
    disableEmailAuth?: boolean;
    mode?: AppMode;
  }) {
    let redirectDomains =
      d.redirectDomains !== undefined ? normalizeRedirectDomains(d.redirectDomains) : [];

    return withTransaction(async db => {
      let app = await db.app.create({
        data: {
          ...getId('app'),
          clientId: await ID.generateId('app_clientId'),
          slug: d.slug || null,
          isSessionless: d.isSessionless ?? false,
          disableEmailAuth: d.disableEmailAuth ?? false,
          defaultRedirectUrl: d.defaultRedirectUrl,
          mode: d.mode ?? 'standard',
          redirectDomains
        }
      });

      if (d.mode === 'horizon') await this.transferHorizonMode(db, app.oid);

      let tenant = await db.tenant.create({
        data: {
          ...getId('tenant'),
          clientId: await ID.generateId('tenant_clientId'),
          appOid: app.oid
        }
      });

      return await db.app.update({
        where: { oid: app.oid },
        data: { defaultTenantOid: tenant.oid },
        include: {
          defaultTenant: true,
          _count: { select: { users: true, tenants: true } }
        }
      });
    });
  }

  async upsertApp(d: {
    defaultRedirectUrl: string;
    slug: string;
    redirectDomains?: string[];
    isSessionless?: boolean;
    disableEmailAuth?: boolean;
    mode?: AppMode;
  }) {
    let existingApp = await db.app.findUnique({
      where: { slug: d.slug },
      include: {
        defaultTenant: true,
        _count: { select: { users: true, tenants: true } }
      }
    });
    if (existingApp?.status === 'deleted') throw appDeletedError();

    try {
      return await this.createApp({
        defaultRedirectUrl: d.defaultRedirectUrl,
        slug: d.slug,
        redirectDomains: d.redirectDomains,
        isSessionless: d.isSessionless,
        disableEmailAuth: d.disableEmailAuth,
        mode: d.mode
      });
    } catch (e: any) {
      if (e.code !== 'P2002') {
        throw e;
      }

      existingApp = await db.app.findUnique({
        where: { slug: d.slug },
        include: {
          defaultTenant: true,
          _count: { select: { users: true, tenants: true } }
        }
      });
      if (!existingApp) throw e;
      if (existingApp.status === 'deleted') throw appDeletedError();
    }

    return await this.updateApp({
      app: existingApp,
      input: {
        // An upsert re-states the app's whole registration, so the redirect URL has to move
        // with it. A horizon app derives it from PASSPORT_AUTH_URL, and leaving it pinned to
        // whatever the app was first created with would strand every existing deployment on
        // a stale wrapper endpoint.
        defaultRedirectUrl: d.defaultRedirectUrl,
        redirectDomains: d.redirectDomains,
        slug: d.slug,
        isSessionless: d.isSessionless,
        disableEmailAuth: d.disableEmailAuth,
        mode: d.mode
      }
    });
  }

  async updateApp(d: {
    app: App;
    input: {
      slug?: string;
      defaultRedirectUrl?: string;
      redirectDomains?: string[];
      isSessionless?: boolean;
      disableEmailAuth?: boolean;
      mode?: AppMode;
    };
  }) {
    let redirectDomains =
      d.input.redirectDomains !== undefined
        ? normalizeRedirectDomains(d.input.redirectDomains)
        : undefined;

    return withTransaction(async db => {
      let app = await db.app.update({
        where: { oid: d.app.oid },
        data: {
          slug: d.input.slug !== undefined ? d.input.slug || null : undefined,
          defaultRedirectUrl: d.input.defaultRedirectUrl,
          isSessionless:
            d.input.isSessionless !== undefined ? d.input.isSessionless : undefined,
          disableEmailAuth:
            d.input.disableEmailAuth !== undefined ? d.input.disableEmailAuth : undefined,
          mode: d.input.mode,
          redirectDomains
        },
        include: {
          defaultTenant: true,
          _count: { select: { users: true, tenants: true } }
        }
      });

      if (d.input.mode === 'horizon') await this.transferHorizonMode(db, app.oid);

      return app;
    });
  }

  async listApps(d?: { search?: string }) {
    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.app.findMany({
            ...opts,
            where: {
              status: 'active',
              ...(d?.search
                ? {
                    OR: [
                      { clientId: { contains: d.search } },
                      { slug: { contains: d.search } }
                    ]
                  }
                : {})
            },
            include: {
              defaultTenant: true,
              _count: { select: { users: true, tenants: true } }
            }
          })
      )
    );
  }

  async getAppBySlug(d: { slug: string }) {
    let app = await db.app.findUnique({ where: { slug: d.slug } });
    if (!app) throw new ServiceError(notFoundError('app', d.slug));
    if (app.status === 'deleted') throw appDeletedError();
    return app;
  }

  async getApp(d: { appId: string }) {
    let app = await db.app.findUnique({
      where: { id: d.appId },
      include: {
        defaultTenant: true,
        tenants: true,
        _count: { select: { users: true } }
      }
    });
    if (!app) throw new ServiceError(notFoundError('app', d.appId));
    if (app.status === 'deleted') throw appDeletedError();

    return app;
  }

  async deleteApp(d: { appId: string }) {
    let app = await db.app.findUnique({ where: { id: d.appId } });
    if (!app || app.purgedAt) return { status: 'deleted' as const };

    let now = new Date();
    let shouldStartPurge =
      app.status !== 'deleted' ||
      !app.purgeStartedAt ||
      now.getTime() - app.purgeStartedAt.getTime() > purgeRestartAfterMs;
    if (!shouldStartPurge) return { status: 'deleting' as const };

    await db.app.update({
      where: { oid: app.oid },
      data: {
        status: 'deleted',
        deletedAt: app.deletedAt ?? now,
        purgeStartedAt: now
      }
    });

    await purgeDeletedAppJob.start(app.id);

    return { status: 'deleting' as const };
  }

  async listTenants(d: { app: App; search?: string }) {
    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.tenant.findMany({
            ...opts,
            where: {
              appOid: d.app.oid,
              ...(d.search ? { clientId: { contains: d.search } } : {})
            },
            include: {
              _count: { select: { users: true } }
            }
          })
      )
    );
  }

  async getTenant(d: { tenantId: string }) {
    let tenant = await db.tenant.findUnique({
      where: { id: d.tenantId },
      include: {
        app: true,
        _count: { select: { users: true } }
      }
    });
    if (!tenant) throw new ServiceError(notFoundError('tenant', d.tenantId));
    return tenant;
  }
}

export let adminService = Service.create('AdminService', () => new AdminServiceImpl()).build();
