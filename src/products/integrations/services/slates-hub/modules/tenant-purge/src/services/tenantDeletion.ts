import { Service } from '@lowerdeck/service';
import { db } from '@mtsrc/slates-hub-db/db';
import { tenantService } from '@mtsrc/slates-hub-module-tenants/tenant';
import { tenantPurgeJob } from '../queues/purge';

let purgeRestartAfterMs = 6 * 60 * 60 * 1000;

class tenantDeletionServiceImpl {
  async deleteTenant(d: { tenantId: string }) {
    let tenant = await tenantService.findTenant(d.tenantId);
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
}

export let tenantDeletionService = Service.create(
  'tenantDeletionService',
  () => new tenantDeletionServiceImpl()
).build();
