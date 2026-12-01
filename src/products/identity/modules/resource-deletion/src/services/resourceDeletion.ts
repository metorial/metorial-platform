import { conflictError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import {
  db,
  type ResourceDeletionResourceType,
  type ResourceDeletionStatus
} from '@metorial/db';
import { resourceDeletionStepQueue } from '../queues/step';

let include = {
  steps: { orderBy: [{ stage: 'asc' as const }, { oid: 'asc' as const }] }
};

class ResourceDeletionService {
  async listDeletions(d: {
    statuses?: ResourceDeletionStatus[];
    resourceTypes?: ResourceDeletionResourceType[];
    organizationOid?: bigint;
  }) {
    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.resourceDeletion.findMany({
            ...opts,
            where: {
              status: d.statuses ? { in: d.statuses } : undefined,
              resourceType: d.resourceTypes ? { in: d.resourceTypes } : undefined,
              organizationOid: d.organizationOid
            },
            include
          })
      )
    );
  }

  async getDeletionById(d: { deletionId: string }) {
    let deletion = await db.resourceDeletion.findUnique({
      where: { id: d.deletionId },
      include
    });
    if (!deletion) throw new ServiceError(notFoundError('resource_deletion', d.deletionId));
    return deletion;
  }

  async getOpenDeletionForResource(d: {
    resourceType: ResourceDeletionResourceType;
    resourceId: string;
  }) {
    return await db.resourceDeletion.findFirst({
      where: {
        resourceType: d.resourceType,
        resourceId: d.resourceId,
        status: { in: ['scheduled', 'superseded', 'purging', 'finalizing'] }
      },
      orderBy: { oid: 'desc' },
      include
    });
  }

  async retryFailedSteps(d: { deletionId: string }) {
    let deletion = await this.getDeletionById(d);
    if (deletion.status !== 'purging' && deletion.status !== 'finalizing') {
      throw new ServiceError(conflictError({ message: 'This deletion has no running purge' }));
    }

    await db.resourceDeletionStep.updateMany({
      where: { deletionOid: deletion.oid, status: 'failed' },
      data: { status: 'pending', attempts: 0 }
    });

    await resourceDeletionStepQueue.add({
      deletionId: deletion.id,
      stage: deletion.status === 'finalizing' ? 'finalize' : 'purge'
    });

    return await this.getDeletionById(d);
  }

  async purgeNow(d: { deletionId: string }) {
    let deletion = await this.getDeletionById(d);

    let updated = await db.resourceDeletion.updateMany({
      where: { oid: deletion.oid, status: 'scheduled' },
      data: { scheduledFor: new Date(), immediate: true }
    });
    if (!updated.count) {
      throw new ServiceError(
        conflictError({ message: 'Only scheduled deletions can be purged early' })
      );
    }

    return await this.getDeletionById(d);
  }
}

export let resourceDeletionService = Service.create(
  'resourceDeletionService',
  () => new ResourceDeletionService()
).build();
