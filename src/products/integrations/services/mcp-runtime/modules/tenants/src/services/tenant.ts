import { badRequestError, goneError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import { db, ID, snowflake, type Tenant } from '@mtsrc/mcp-runtime-db';
import { integrationsOAuthCallbackUrl, oauthCallbackUrl } from '@mtsrc/mcp-runtime-env';
import { linkFunctionBayTenant } from '../internal/functionBayTenant';
import { tenantPurgeJob } from '../queues/purge';

let purgeRestartAfterMs = 6 * 60 * 60 * 1000;

let tenantDeletedError = () =>
  new ServiceError(
    goneError({
      code: 'tenant_deleted',
      message: 'The tenant has been deleted and cannot be used or recreated.'
    })
  );

let tenantSuspendedError = () =>
  new ServiceError(
    goneError({ code: 'tenant_suspended', message: 'The tenant is suspended.' })
  );

export let assertTenantActive = (tenant: Pick<Tenant, 'status'>) => {
  if (tenant.status === 'deleted') throw tenantDeletedError();
  if (tenant.status === 'suspended') throw tenantSuspendedError();
};

class tenantServiceImpl {
  async upsertTenant(d: {
    input: {
      name: string;
      identifier: string;
      logRetentionInDays?: number;
      storeContent?: boolean;
      collectErrors?: boolean;
    };
  }) {
    let existing = await db.tenant.findUnique({
      where: { identifier: d.input.identifier },
      select: { status: true }
    });
    if (existing?.status === 'deleted') throw tenantDeletedError();

    let tenant = await db.tenant.upsert({
      where: { identifier: d.input.identifier },
      update: {
        name: d.input.name,
        logRetentionInDays: d.input.logRetentionInDays,
        storeContent: d.input.storeContent,
        collectErrors: d.input.collectErrors
      },
      create: {
        oid: snowflake.nextId(),
        id: await ID.generateId('tenant'),
        name: d.input.name,
        identifier: d.input.identifier,
        logRetentionInDays: d.input.logRetentionInDays,
        storeContent: d.input.storeContent ?? true,
        collectErrors: d.input.collectErrors ?? true
      }
    });

    return await linkFunctionBayTenant(tenant);
  }

  async getOAuthCallbackSettings(d: { identifier: string }) {
    let tenant = await db.tenant.findUnique({
      where: { identifier: d.identifier },
      select: { dynamicOAuthCallbackUrlOverride: true }
    });

    return {
      dynamicOAuthCallbackUrlOverride: tenant?.dynamicOAuthCallbackUrlOverride ?? null,
      defaultUrl: integrationsOAuthCallbackUrl ?? oauthCallbackUrl
    };
  }

  async updateOAuthCallbackSettings(d: {
    tenant: Tenant;
    callbackUrlOverride: string | null;
  }) {
    if (d.callbackUrlOverride != null) {
      let url = URL.parse(d.callbackUrlOverride);

      if (
        url?.protocol !== 'https:' ||
        !/^https:\/\/[^/@?#\\\s]+(?:\/[^?#\\\s]*)?$/i.test(d.callbackUrlOverride) ||
        url.username ||
        url.password
      ) {
        throw new ServiceError(
          badRequestError({
            message: 'Enter an HTTPS callback URL without credentials, a query, or a fragment'
          })
        );
      }
    }

    await db.tenant.update({
      where: { oid: d.tenant.oid },
      data: { dynamicOAuthCallbackUrlOverride: d.callbackUrlOverride }
    });

    return { dynamicOAuthCallbackUrlOverride: d.callbackUrlOverride };
  }

  async getTenantById(d: { id: string }) {
    let tenant = await this.findTenant(d.id);
    if (!tenant) throw new ServiceError(notFoundError('tenant'));

    assertTenantActive(tenant);

    return tenant;
  }

  async suspendTenant(d: { tenantId: string }) {
    let tenant = await this.findTenant(d.tenantId);
    if (!tenant) throw new ServiceError(notFoundError('tenant'));
    if (tenant.status === 'deleted') throw tenantDeletedError();

    let suspended = await db.tenant.update({
      where: { oid: tenant.oid },
      data: { status: 'suspended' }
    });

    await this.disconnectConnections(tenant);

    return suspended;
  }

  async resumeTenant(d: { tenantId: string }) {
    let tenant = await this.findTenant(d.tenantId);
    if (!tenant) throw new ServiceError(notFoundError('tenant'));
    if (tenant.status === 'deleted') throw tenantDeletedError();

    return await db.tenant.update({
      where: { oid: tenant.oid },
      data: { status: 'active' }
    });
  }

  async deleteTenant(d: { tenantId: string }) {
    let tenant = await this.findTenant(d.tenantId);
    if (!tenant || tenant.purgedAt) return { status: 'deleted' as const };

    let now = new Date();
    let shouldStartPurge =
      tenant.status !== 'deleted' ||
      !tenant.purgeStartedAt ||
      now.getTime() - tenant.purgeStartedAt.getTime() > purgeRestartAfterMs;
    if (!shouldStartPurge) return { status: 'deleting' as const };

    await db.tenant.update({
      where: { oid: tenant.oid },
      data: {
        status: 'deleted',
        deletedAt: tenant.deletedAt ?? now,
        purgeStartedAt: now
      }
    });

    await this.disconnectConnections(tenant);
    await tenantPurgeJob.start(tenant.id);

    return { status: 'deleting' as const };
  }

  async listInactiveTenantOids(d: { tenantOids: bigint[] }) {
    if (!d.tenantOids.length) return [];

    let tenants = await db.tenant.findMany({
      where: { oid: { in: d.tenantOids }, status: { not: 'active' } },
      select: { oid: true }
    });

    return tenants.map(tenant => tenant.oid);
  }

  private async disconnectConnections(tenant: Tenant) {
    await db.serverConnection.updateMany({
      where: { tenantOid: tenant.oid, status: { in: ['new', 'connected'] } },
      data: { status: 'disconnected' }
    });
  }

  private async findTenant(id: string) {
    return await db.tenant.findFirst({
      where: { OR: [{ id }, { identifier: id }] }
    });
  }
}

export let tenantService = Service.create(
  'tenantService',
  () => new tenantServiceImpl()
).build();
