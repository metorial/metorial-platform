import { db } from '@metorial/db';
import { createQueue, QueueRetryError } from '@metorial/queue';
import {
  sendOrganizationDeletionScheduledEmail,
  sendOrganizationRestoredEmail
} from '../email/deletion';

type DeletionEmailKind = 'deleted' | 'restored';

export let organizationDeletionEmailManyQueue = createQueue<{
  organizationId: string;
  kind: DeletionEmailKind;
}>({
  name: 'org/deletion/email/many',
  workerOpts: { concurrency: 5 }
});

export let organizationDeletionEmailSingleQueue = createQueue<{
  memberId: string;
  kind: DeletionEmailKind;
  scheduledFor?: string;
}>({
  name: 'org/deletion/email/single',
  workerOpts: { concurrency: 5 }
});

export let organizationDeletionEmailManyProcessor = organizationDeletionEmailManyQueue.process(
  async ({ organizationId, kind }) => {
    let organization = await db.organization.findUnique({ where: { id: organizationId } });
    if (!organization) throw new QueueRetryError();

    let scheduledFor: string | undefined;
    if (kind == 'deleted') {
      let deletion = await db.resourceDeletion.findFirst({
        where: {
          resourceType: 'organization',
          resourceId: organization.id,
          status: 'scheduled'
        },
        orderBy: { createdAt: 'desc' }
      });
      if (!deletion || deletion.scheduledFor <= new Date()) return;

      scheduledFor = deletion.scheduledFor.toISOString();
    }

    let cursor: string | undefined;
    while (true) {
      let members = await db.organizationMember.findMany({
        where: {
          organizationOid: organization.oid,
          role: 'admin',
          status: 'active',
          id: cursor ? { gt: cursor } : undefined
        },
        orderBy: { id: 'asc' },
        take: 500
      });
      if (!members.length) return;

      await organizationDeletionEmailSingleQueue.addManyWithOps(
        members.map(member => ({
          data: { memberId: member.id, kind, scheduledFor },
          opts: { id: `${kind}-${organization.id}-${member.id}-${scheduledFor ?? 'now'}` }
        }))
      );

      if (members.length < 500) return;
      cursor = members[members.length - 1]!.id;
    }
  }
);

export let organizationDeletionEmailSingleProcessor =
  organizationDeletionEmailSingleQueue.process(async ({ memberId, kind, scheduledFor }) => {
    let member = await db.organizationMember.findUnique({
      where: { id: memberId },
      include: { actor: true, organization: true }
    });
    if (!member) throw new QueueRetryError();
    if (member.status != 'active' || member.role != 'admin' || !member.actor.email) return;

    if (kind == 'deleted') {
      if (!scheduledFor) return;

      await sendOrganizationDeletionScheduledEmail.send({
        to: [member.actor.email],
        data: { organization: member.organization, scheduledFor: new Date(scheduledFor) }
      });
      return;
    }

    await sendOrganizationRestoredEmail.send({
      to: [member.actor.email],
      data: { organization: member.organization }
    });
  });
