import { goneError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type { Tenant } from '@mtsrc/slates-hub-db/client';
import { db } from '@mtsrc/slates-hub-db/db';
import { getId } from '@mtsrc/slates-hub-db/id';
import { tenantPurgeJob } from '../queues/purge';

let purgeRestartAfterMs = 6 * 60 * 60 * 1000;

let include = {};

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
      storeToolCallAttachments?: boolean;
      disableCallbacks?: boolean;
    };
  }) {
    let existing = await db.tenant.findUnique({
      where: { identifier: d.input.identifier },
      select: { status: true }
    });
    if (existing?.status === 'deleted') throw tenantDeletedError();

    return await db.tenant.upsert({
      where: { identifier: d.input.identifier },
      update: {
        name: d.input.name,
        logRetentionInDays: d.input.logRetentionInDays,
        storeContent: d.input.storeContent,
        collectErrors: d.input.collectErrors,
        storeToolCallAttachments: d.input.storeToolCallAttachments,
        disableCallbacks: d.input.disableCallbacks
      },
      create: {
        ...getId('tenant'),
        name: d.input.name,
        identifier: d.input.identifier,
        logRetentionInDays: d.input.logRetentionInDays,
        storeContent: d.input.storeContent ?? true,
        collectErrors: d.input.collectErrors ?? true,
        storeToolCallAttachments: d.input.storeToolCallAttachments ?? true,
        disableCallbacks: d.input.disableCallbacks ?? false
      },
      include
    });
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

    return await db.tenant.update({
      where: { oid: tenant.oid },
      data: { status: 'suspended' }
    });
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

    await tenantPurgeJob.start(tenant.id);

    return { status: 'deleting' as const };
  }

  private async findTenant(id: string) {
    return await db.tenant.findFirst({
      where: { OR: [{ id }, { identifier: id }] },
      include
    });
  }
}

export let tenantService = Service.create(
  'tenantService',
  () => new tenantServiceImpl()
).build();

// Sentinel tenant that owns infrastructure (secrets, invocations) for
// resources that aren't linked to a real tenant, e.g. global webhook
// registrations configured from the admin panel.
export let globalTenant = await tenantService.upsertTenant({
  input: {
    identifier: '__slates_global__',
    name: 'Global (Slates Hub)'
  }
});
