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

class tenantServiceImpl {
  async upsertTenant(d: {
    input: {
      name: string;
      identifier: string;
    };
  }) {
    let existing = await db.tenant.findUnique({
      where: { identifier: d.input.identifier },
      select: { status: true }
    });
    if (existing?.status === 'deleted') throw tenantDeletedError();

    return await db.tenant.upsert({
      where: { identifier: d.input.identifier },
      update: { name: d.input.name },
      create: {
        oid: snowflake.nextId(),
        id: await ID.generateId('tenant'),
        name: d.input.name,
        identifier: d.input.identifier
      },
      include
    });
  }

  async findTenant(d: { id: string }) {
    return await db.tenant.findFirst({
      where: { OR: [{ id: d.id }, { identifier: d.id }] },
      include
    });
  }

  async getTenantById(d: { id: string }) {
    let tenant = await this.findTenant(d);
    if (!tenant) throw new ServiceError(notFoundError('tenant'));

    if (tenant.status === 'deleted') throw tenantDeletedError();
    if (tenant.status === 'suspended') throw tenantSuspendedError();

    return tenant;
  }

  async getTenantForLifecycle(d: { id: string }) {
    let tenant = await this.findTenant(d);
    if (!tenant) throw new ServiceError(notFoundError('tenant'));
    if (tenant.status === 'deleted') throw tenantDeletedError();

    return tenant;
  }

  async suspendTenant(d: { tenant: Tenant }) {
    return await db.tenant.update({
      where: { oid: d.tenant.oid },
      data: { status: 'suspended' },
      include
    });
  }

  async resumeTenant(d: { tenant: Tenant }) {
    return await db.tenant.update({
      where: { oid: d.tenant.oid },
      data: { status: 'active' },
      include
    });
  }

  async deleteTenant(d: { tenantId: string }) {
    let tenant = await this.findTenant({ id: d.tenantId });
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

    await purgeDeletedTenantJob.start(tenant.id);

    return { status: 'deleting' as const };
  }
}

export let tenantService = Service.create(
  'tenantService',
  () => new tenantServiceImpl()
).build();
