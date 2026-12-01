import { createLocallyCachedFunction } from '@lowerdeck/cache';
import { forbiddenError, goneError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type { Tenant } from '../../prisma/generated/client';
import { db } from '../db';
import { ID, snowflake } from '../id';
import { purgeDeletedTenantJob } from '../queues/purgeDeletedTenant';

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
    forbiddenError({ code: 'tenant_suspended', message: 'The tenant is suspended.' })
  );

let assertTenantUsable = (tenant: Tenant) => {
  if (tenant.status === 'deleted') throw tenantDeletedError();
  if (tenant.status === 'suspended') throw tenantSuspendedError();

  return tenant;
};

let findTenant = async (idOrIdentifier: string) =>
  await db.tenant.findFirst({
    where: { OR: [{ id: idOrIdentifier }, { identifier: idOrIdentifier }] },
    include
  });

let defaultTenantById = new Map<string, Tenant>();
let defaultTenantByIdentifier = new Map<string, Tenant>();

let uncacheDefaultTenant = (tenant: Tenant) => {
  defaultTenantById.delete(tenant.id);
  defaultTenantByIdentifier.delete(tenant.identifier);
};

let cacheDefaultTenant = (tenant: Tenant) => {
  if (!tenant.isServiceDefault || tenant.status !== 'active')
    return uncacheDefaultTenant(tenant);

  defaultTenantById.set(tenant.id, tenant);
  defaultTenantByIdentifier.set(tenant.identifier, tenant);
};

let getCachedDefaultTenant = (idOrIdentifier: string) =>
  defaultTenantById.get(idOrIdentifier) ?? defaultTenantByIdentifier.get(idOrIdentifier);

let getTenantFromDb = createLocallyCachedFunction({
  getHash: (id: string) => id,
  provider: async (id: string) => {
    let tenant = await findTenant(id);
    if (!tenant) throw new ServiceError(notFoundError('tenant'));

    if (tenant.isServiceDefault) cacheDefaultTenant(tenant);

    return tenant;
  },
  ttlSeconds: 60
});

class tenantServiceImpl {
  async upsertTenant(d: {
    input: {
      name: string;
      identifier: string;
      isServiceDefault?: boolean;
      hasAutomaticEnclaveOverride?: boolean;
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
        isServiceDefault: d.input.isServiceDefault,
        hasAutomaticEnclaveOverride: d.input.hasAutomaticEnclaveOverride
      },
      create: {
        oid: snowflake.nextId(),
        id: await ID.generateId('tenant'),
        name: d.input.name,
        identifier: d.input.identifier,
        isServiceDefault: d.input.isServiceDefault,
        hasAutomaticEnclaveOverride: d.input.hasAutomaticEnclaveOverride
      },
      include
    });

    cacheDefaultTenant(tenant);

    return tenant;
  }

  async getTenantById(d: { id: string }) {
    let cachedDefault = getCachedDefaultTenant(d.id);
    if (cachedDefault) return cachedDefault;

    return assertTenantUsable(await getTenantFromDb(d.id));
  }

  async getTenantForLifecycle(d: { id: string }) {
    let tenant = await findTenant(d.id);
    if (!tenant) throw new ServiceError(notFoundError('tenant'));
    if (tenant.status === 'deleted') throw tenantDeletedError();

    return tenant;
  }

  async suspendTenant(d: { tenant: Tenant }) {
    let tenant = await db.tenant.update({
      where: { oid: d.tenant.oid },
      data: { status: 'suspended' },
      include
    });

    uncacheDefaultTenant(tenant);

    return tenant;
  }

  async resumeTenant(d: { tenant: Tenant }) {
    let tenant = await db.tenant.update({
      where: { oid: d.tenant.oid },
      data: { status: 'active' },
      include
    });

    cacheDefaultTenant(tenant);

    return tenant;
  }

  async deleteTenant(d: { tenantId: string }) {
    let tenant = await findTenant(d.tenantId);
    if (!tenant || tenant.purgedAt) return { status: 'deleted' as const };

    uncacheDefaultTenant(tenant);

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

    await purgeDeletedTenantJob.start(tenant.id);

    return { status: 'deleting' as const };
  }
}

export let tenantService = Service.create(
  'tenantService',
  () => new tenantServiceImpl()
).build();
