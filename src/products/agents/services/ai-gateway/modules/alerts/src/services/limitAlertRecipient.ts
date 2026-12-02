import { conflictError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import {
  db,
  getId,
  type Instance,
  type LimitAlert,
  type LimitAlertRecipient,
  type Organization
} from '@mtsrc/ai-gateway-db';

export let limitAlertRecipientInclude = { alert: true } as const;

let isUniqueViolation = (error: unknown) =>
  (error as { code?: string } | null)?.code == 'P2002';

class LimitAlertRecipientServiceImpl {
  async createLimitAlertRecipient(d: {
    alert: Pick<LimitAlert, 'oid'>;
    memberRef: string;
    createdByRef?: string;
  }) {
    try {
      return await db.limitAlertRecipient.create({
        data: {
          ...getId('limitAlertRecipient'),
          memberRef: d.memberRef,
          createdByRef: d.createdByRef,
          alertOid: d.alert.oid
        },
        include: limitAlertRecipientInclude
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;

      throw new ServiceError(
        conflictError({ message: 'This member already receives this alert.' })
      );
    }
  }

  async getLimitAlertRecipientById(d: {
    instance: Pick<Instance, 'oid'>;
    recipientId: string;
  }) {
    let recipient = await db.limitAlertRecipient.findFirst({
      where: { id: d.recipientId, alert: { instanceOid: d.instance.oid } },
      include: limitAlertRecipientInclude
    });
    if (!recipient) throw new ServiceError(notFoundError('alert_recipient', d.recipientId));

    return recipient;
  }

  async listLimitAlertRecipients(d: {
    instance: Pick<Instance, 'oid'>;
    ids?: string[];
    alertIds?: string[];
    memberRefs?: string[];
  }) {
    return Paginator.create(({ prisma }) =>
      prisma(
        async opts =>
          await db.limitAlertRecipient.findMany({
            ...opts,
            where: {
              id: d.ids?.length ? { in: d.ids } : undefined,
              alert: {
                instanceOid: d.instance.oid,
                id: d.alertIds?.length ? { in: d.alertIds } : undefined
              },
              memberRef: d.memberRefs?.length ? { in: d.memberRefs } : undefined
            },
            include: limitAlertRecipientInclude
          })
      )
    );
  }

  async deleteLimitAlertRecipient(d: { recipient: LimitAlertRecipient }) {
    await db.limitAlertRecipient.delete({ where: { oid: d.recipient.oid } });

    return d.recipient;
  }

  async removeMember(d: { organization: Pick<Organization, 'oid'>; memberRef: string }) {
    let [alerts, instances] = await Promise.all([
      db.limitAlertRecipient.deleteMany({
        where: {
          memberRef: d.memberRef,
          alert: { instance: { organizationOid: d.organization.oid } }
        }
      }),
      db.instanceAlertRecipient.deleteMany({
        where: {
          memberRef: d.memberRef,
          instance: { organizationOid: d.organization.oid }
        }
      })
    ]);

    return { alertRecipients: alerts.count, instanceRecipients: instances.count };
  }
}

export let limitAlertRecipientService = Service.create(
  'limitAlertRecipientService',
  () => new LimitAlertRecipientServiceImpl()
).build();
