import { goneError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import { db } from '../db';
import { ID, snowflake } from '../id';
import { purgeDeletedTenantJob } from '../queues/purgeDeletedTenant';

let purgeRestartAfterMs = 6 * 60 * 60 * 1000;

export let tenantDeletedError = () =>
  new ServiceError(
    goneError({
      code: 'tenant_deleted',
      message: 'The tenant has been deleted and cannot be used or recreated.'
    })
  );

class tenantServiceImpl {
  async upsertTenant(d: {
    input: {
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
      update: {},
      create: {
        oid: snowflake.nextId(),
        id: await ID.generateId('tenant'),
        identifier: d.input.identifier
      }
    });
  }

  async getTenantById(d: { id: string }) {
    let tenant = await this.findTenant(d);
    if (!tenant) throw new ServiceError(notFoundError('tenant'));
    if (tenant.status === 'deleted') throw tenantDeletedError();

    return tenant;
  }

  async getTenantByIdSafe(d: { id: string }) {
    let tenant = await this.findTenant(d);
    if (!tenant || tenant.status === 'deleted') return undefined;

    return tenant;
  }

  private async findTenant(d: { id: string }) {
    return await db.tenant.findFirst({
      where: { OR: [{ id: d.id }, { identifier: d.id }] }
    });
  }

  async purgeTenant(d: { tenantId: string }) {
    let tenant = await db.tenant.findFirst({
      where: { OR: [{ id: d.tenantId }, { identifier: d.tenantId }] }
    });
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
