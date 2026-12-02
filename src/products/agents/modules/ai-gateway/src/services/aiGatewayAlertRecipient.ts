import { badRequestError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import { Fabric } from '@metorial/fabric';
import { assertAlertMembers, findAlertMembers } from '../lib/alertMembers';
import { toAuditAlertRecipient } from '../lib/audit';
import type {
  AiGatewayInstanceAlertRecipient,
  AiGatewayLimitAlertRecipient
} from '../lib/client';
import { createGatewayPaginator } from '../lib/paginator';
import type { ScopedInstance } from '../lib/scope';
import { aiGatewayTenantService } from './aiGatewayTenant';

let limitAlertRecipientPrefix = 'agar_';
let instanceAlertRecipientPrefix = 'agir_';

export type AiGatewayAlertRecipient = {
  id: string;
  limitAlertId: string | null;
  memberRef: string;
  createdByRef: string | null;
  createdAt: Date;
};

let fromLimitAlertRecipient = (
  recipient: AiGatewayLimitAlertRecipient
): AiGatewayAlertRecipient => ({
  id: recipient.id,
  limitAlertId: recipient.alertId,
  memberRef: recipient.memberRef,
  createdByRef: recipient.createdByRef,
  createdAt: recipient.createdAt
});

let fromInstanceAlertRecipient = (
  recipient: AiGatewayInstanceAlertRecipient
): AiGatewayAlertRecipient => ({
  id: recipient.id,
  limitAlertId: null,
  memberRef: recipient.memberRef,
  createdByRef: recipient.createdByRef,
  createdAt: recipient.createdAt
});

class AiGatewayAlertRecipientServiceImpl {
  list(d: {
    instance: ScopedInstance;
    ids?: string[];
    limitAlertIds?: string[];
    memberIds?: string[];
    allAlerts?: boolean;
  }) {
    if (d.allAlerts && d.limitAlertIds?.length) {
      throw new ServiceError(
        badRequestError({
          message: 'limit_alert_id and all_alerts cannot be combined.'
        })
      );
    }

    return createGatewayPaginator(async page => {
      let { gateway, scope } = await aiGatewayTenantService.ensure(d);

      if (d.allAlerts) {
        let result = await gateway.instanceAlertRecipient.list({
          ...scope,
          ids: d.ids,
          memberRefs: d.memberIds,
          ...page
        });

        return { ...result, items: result.items.map(fromInstanceAlertRecipient) };
      }

      let result = await gateway.limitAlertRecipient.list({
        ...scope,
        ids: d.ids,
        limitAlertIds: d.limitAlertIds,
        memberRefs: d.memberIds,
        ...page
      });

      return { ...result, items: result.items.map(fromLimitAlertRecipient) };
    });
  }

  async get(d: { instance: ScopedInstance; alertRecipientId: string }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    if (d.alertRecipientId.startsWith(limitAlertRecipientPrefix)) {
      return fromLimitAlertRecipient(
        await gateway.limitAlertRecipient.get({
          ...scope,
          recipientId: d.alertRecipientId
        })
      );
    }

    if (d.alertRecipientId.startsWith(instanceAlertRecipientPrefix)) {
      return fromInstanceAlertRecipient(
        await gateway.instanceAlertRecipient.get({
          ...scope,
          recipientId: d.alertRecipientId
        })
      );
    }

    throw new ServiceError(notFoundError('alert_recipient', d.alertRecipientId));
  }

  async create(d: {
    instance: ScopedInstance;
    auditScope: AuditScope;
    createdByMemberId?: string;
    input: { memberId: string; limitAlertId?: string };
  }) {
    await assertAlertMembers({
      organization: d.instance.organization,
      memberIds: [d.input.memberId]
    });

    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let recipient = d.input.limitAlertId
      ? fromLimitAlertRecipient(
          await gateway.limitAlertRecipient.create({
            ...scope,
            limitAlertId: d.input.limitAlertId,
            memberRef: d.input.memberId,
            createdByRef: d.createdByMemberId
          })
        )
      : fromInstanceAlertRecipient(
          await gateway.instanceAlertRecipient.create({
            ...scope,
            memberRef: d.input.memberId,
            createdByRef: d.createdByMemberId
          })
        );

    await Fabric.fire('ai_gateway.alert_recipient.created:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      alertRecipient: toAuditAlertRecipient(recipient)
    });

    return recipient;
  }

  async delete(d: {
    instance: ScopedInstance;
    auditScope: AuditScope;
    recipient: AiGatewayAlertRecipient;
  }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    if (d.recipient.limitAlertId) {
      await gateway.limitAlertRecipient.delete({ ...scope, recipientId: d.recipient.id });
    } else {
      await gateway.instanceAlertRecipient.delete({ ...scope, recipientId: d.recipient.id });
    }

    await Fabric.fire('ai_gateway.alert_recipient.deleted:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      alertRecipient: toAuditAlertRecipient(d.recipient)
    });

    return d.recipient;
  }

  async hasInstanceRecipients(d: { instance: ScopedInstance }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let { items } = await gateway.instanceAlertRecipient.list({
      ...scope,
      limit: 1,
      order: 'asc'
    });

    return items.length > 0;
  }

  async findMembers(d: {
    instance: ScopedInstance;
    recipients: Pick<AiGatewayAlertRecipient, 'memberRef'>[];
  }) {
    return await findAlertMembers({
      organization: d.instance.organization,
      memberIds: d.recipients.map(recipient => recipient.memberRef)
    });
  }
}

export let aiGatewayAlertRecipientService = Service.create(
  'aiGatewayAlertRecipientService',
  () => new AiGatewayAlertRecipientServiceImpl()
).build();
