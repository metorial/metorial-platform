import { goneError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type { KeyProvider, Tenant } from '../../prisma/generated/client';
import { db } from '../db';
import { ID, snowflake } from '../id';
import { purgeDeletedTenantJob } from '../queues/purgeDeletedTenant';
import { keyProviderService } from './keyProvider';

let purgeRestartAfterMs = 6 * 60 * 60 * 1000;

let include = {
  defaultKeyProvider: true
};

let tenantDeletedError = () =>
  new ServiceError(
    goneError({
      code: 'tenant_deleted',
      message: 'The tenant has been deleted and cannot be used or recreated.'
    })
  );

type TenantWithDefaultKeyProvider = Tenant & {
  defaultKeyProvider: KeyProvider | null;
};

class TenantServiceImpl {
  async upsertTenant(d: {
    input: {
      name: string;
      identifier: string;
      keyReuseTimeSeconds?: number | null;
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
        keyReuseTimeSeconds: d.input.keyReuseTimeSeconds ?? undefined
      },
      create: {
        oid: snowflake.nextId(),
        id: await ID.generateId('tenant'),
        name: d.input.name,
        identifier: d.input.identifier,
        keyReuseTimeSeconds: d.input.keyReuseTimeSeconds ?? undefined
      },
      include
    });

    return await this.withEffectiveDefaultKeyProvider(tenant);
  }

  async getTenantById(d: { id: string }) {
    let tenant = await db.tenant.findFirst({
      where: { OR: [{ id: d.id }, { identifier: d.id }] },
      include
    });
    if (!tenant) throw new ServiceError(notFoundError('tenant'));
    if (tenant.status === 'deleted') throw tenantDeletedError();
    if (tenant.status === 'suspended') {
      throw new ServiceError(
        goneError({ code: 'tenant_suspended', message: 'The tenant is suspended.' })
      );
    }

    return await this.withEffectiveDefaultKeyProvider(tenant);
  }

  async deleteTenant(d: { tenantId: string }) {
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

  private async withEffectiveDefaultKeyProvider(tenant: TenantWithDefaultKeyProvider) {
    if (tenant.defaultKeyProvider) return tenant;

    let defaultKeyProvider = await keyProviderService.resolveForTenant({ tenant });
    return {
      ...tenant,
      defaultKeyProvider
    };
  }
}

export let tenantService = Service.create(
  'tenantService',
  () => new TenantServiceImpl()
).build();
