import { conflictError, ServiceError } from '@lowerdeck/error';
import {
  ResourceDeletionResourceType,
  ResourceDeletionSource,
  ID,
  withTransaction
} from '@metorial/db';
import { addDays, addHours, max } from 'date-fns';
import { resourceDeletionSettings } from '../env';

let minimumFinalizeDelayHours = 24;

export type ResourceDeletionRequest = {
  source: ResourceDeletionSource;
  reason?: string;
  immediate?: boolean;
  requestedByActorOid?: bigint;
  requestedByAdminId?: string;
};

export let scheduleResourceDeletion = async (
  d: ResourceDeletionRequest & {
    resourceType: ResourceDeletionResourceType;
    resourceId: string;
    nameSnapshot: string;
    organizationOid: bigint;
    projectOid?: bigint;
    instanceOid?: bigint;
  }
) =>
  await withTransaction(
    async db => {
      let now = new Date();
      let scheduledFor = d.immediate
        ? now
        : addHours(now, resourceDeletionSettings.gracePeriodHours);
      let finalizeAfter = max([
        addDays(now, resourceDeletionSettings.completeAfterDays),
        addHours(scheduledFor, minimumFinalizeDelayHours)
      ]);

      let deletion = await db.resourceDeletion.create({
        data: {
          id: await ID.generateId('resourceDeletion'),
          resourceType: d.resourceType,
          resourceId: d.resourceId,
          nameSnapshot: d.nameSnapshot,
          organizationOid: d.organizationOid,
          projectOid: d.projectOid,
          instanceOid: d.instanceOid,
          status: 'scheduled',
          source: d.source,
          reason: d.reason,
          immediate: !!d.immediate,
          requestedByActorOid: d.requestedByActorOid,
          requestedByAdminId: d.requestedByAdminId,
          scheduledFor,
          finalizeAfter
        }
      });

      // A pending deletion of a child resource is folded into its parent's deletion so the
      // parent's purge owns it. Restoring the parent puts the child back on its own schedule.
      if (d.resourceType !== 'instance') {
        await db.resourceDeletion.updateMany({
          where: {
            oid: { not: deletion.oid },
            status: 'scheduled',
            organizationOid: d.organizationOid,
            projectOid: d.resourceType === 'project' ? d.projectOid : undefined,
            resourceType:
              d.resourceType === 'organization' ? { not: 'organization' } : 'instance'
          },
          data: { status: 'superseded', parentDeletionOid: deletion.oid }
        });
      }

      return deletion;
    },
    { ifExists: true }
  );

export let cancelResourceDeletion = async (d: {
  resourceType: ResourceDeletionResourceType;
  resourceId: string;
}) =>
  await withTransaction(
    async db => {
      let deletion = await db.resourceDeletion.findFirst({
        where: { resourceType: d.resourceType, resourceId: d.resourceId, status: 'scheduled' }
      });
      if (!deletion) {
        throw new ServiceError(
          conflictError({
            message: `This ${d.resourceType} can no longer be restored because its data is already being purged`
          })
        );
      }

      let cancelled = await db.resourceDeletion.updateMany({
        where: { oid: deletion.oid, status: 'scheduled' },
        data: { status: 'cancelled', cancelledAt: new Date() }
      });
      if (!cancelled.count) {
        throw new ServiceError(
          conflictError({
            message: `This ${d.resourceType} can no longer be restored because its data is already being purged`
          })
        );
      }

      await db.resourceDeletion.updateMany({
        where: { parentDeletionOid: deletion.oid, status: 'superseded' },
        data: { status: 'scheduled', parentDeletionOid: null }
      });

      return deletion;
    },
    { ifExists: true }
  );
