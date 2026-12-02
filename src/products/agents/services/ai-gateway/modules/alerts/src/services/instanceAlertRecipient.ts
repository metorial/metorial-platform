import { conflictError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import { db, getId, type Instance, type InstanceAlertRecipient } from '@mtsrc/ai-gateway-db';

let isUniqueViolation = (error: unknown) =>
  (error as { code?: string } | null)?.code == 'P2002';

class InstanceAlertRecipientServiceImpl {
  async createInstanceAlertRecipient(d: {
    instance: Pick<Instance, 'oid'>;
    memberRef: string;
    createdByRef?: string;
  }) {
    try {
      return await db.instanceAlertRecipient.create({
        data: {
          ...getId('instanceAlertRecipient'),
          memberRef: d.memberRef,
          createdByRef: d.createdByRef,
          instanceOid: d.instance.oid
        }
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;

      throw new ServiceError(
        conflictError({ message: 'This member already receives every alert of the instance.' })
      );
    }
  }

  async getInstanceAlertRecipientById(d: {
    instance: Pick<Instance, 'oid'>;
    recipientId: string;
  }) {
    let recipient = await db.instanceAlertRecipient.findFirst({
      where: { id: d.recipientId, instanceOid: d.instance.oid }
    });
    if (!recipient) throw new ServiceError(notFoundError('alert_recipient', d.recipientId));

    return recipient;
  }

  async listInstanceAlertRecipients(d: {
    instance: Pick<Instance, 'oid'>;
    ids?: string[];
    memberRefs?: string[];
  }) {
    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.instanceAlertRecipient.findMany({
            ...opts,
            where: {
              instanceOid: d.instance.oid,
              id: d.ids?.length ? { in: d.ids } : undefined,
              memberRef: d.memberRefs?.length ? { in: d.memberRefs } : undefined
            }
          })
      )
    );
  }

  async deleteInstanceAlertRecipient(d: { recipient: InstanceAlertRecipient }) {
    await db.instanceAlertRecipient.delete({ where: { oid: d.recipient.oid } });

    return d.recipient;
  }
}

export let instanceAlertRecipientService = Service.create(
  'instanceAlertRecipientService',
  () => new InstanceAlertRecipientServiceImpl()
).build();
