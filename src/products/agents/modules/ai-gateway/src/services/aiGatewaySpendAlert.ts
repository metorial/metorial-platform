import { badRequestError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import type { OrganizationMember } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { notificationService } from '@metorial/module-organization';
import { toAuditSpendAlert } from '../lib/audit';
import type { AiGateway, AiGatewayInput, AiGatewaySpendAlert } from '../lib/client';
import { createGatewayPaginator } from '../lib/paginator';
import type { ScopedInstance } from '../lib/scope';
import { assertAlertMembers, findAlertMembers } from '../lib/spendAlertMembers';
import { buildSpendAlertNotification } from '../lib/spendAlertNotification';
import { aiGatewayConsumerService } from './aiGatewayConsumer';
import { aiGatewayTenantService } from './aiGatewayTenant';

type CreateInput = AiGatewayInput<AiGateway['spendAlert']['create']>;

class AiGatewaySpendAlertServiceImpl {
  list(d: { instance: ScopedInstance; tokenId?: string; consumerId?: string }) {
    return createGatewayPaginator(async page => {
      let { gateway, scope } = await aiGatewayTenantService.ensure(d);

      return await gateway.spendAlert.list({
        ...scope,
        tokenId: d.tokenId,
        consumerRef: d.consumerId,
        ...page
      });
    });
  }

  async get(d: { instance: ScopedInstance; spendAlertId: string }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    return await gateway.spendAlert.get({ ...scope, spendAlertId: d.spendAlertId });
  }

  async create(d: {
    instance: ScopedInstance;
    auditScope: AuditScope;
    input: Omit<CreateInput, 'consumerRef' | 'memberRefs'> & {
      consumerId?: string;
      memberIds?: string[];
    };
  }) {
    await assertAlertMembers({
      organization: d.instance.organization,
      memberIds: d.input.memberIds
    });

    let consumer = d.input.consumerId
      ? await aiGatewayConsumerService.ensure({
          instance: d.instance,
          consumerId: d.input.consumerId
        })
      : undefined;

    let { gateway, scope } = await aiGatewayTenantService.ensure(d);
    let spendAlert = await gateway.spendAlert.create({
      ...scope,
      scope: d.input.scope,
      limitId: d.input.limitId,
      tokenId: d.input.tokenId,
      consumerRef: consumer?.id,
      thresholds: d.input.thresholds,
      notifyAdmins: d.input.notifyAdmins,
      memberRefs: d.input.memberIds,
      enabled: d.input.enabled
    });

    await Fabric.fire('ai_gateway.spend_alert.created:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      spendAlert: toAuditSpendAlert(spendAlert)
    });

    return spendAlert;
  }

  async update(d: {
    instance: ScopedInstance;
    spendAlert: AiGatewaySpendAlert;
    auditScope: AuditScope;
    input: {
      thresholds?: number[];
      notifyAdmins?: boolean;
      memberIds?: string[];
      enabled?: boolean;
    };
  }) {
    await assertAlertMembers({
      organization: d.instance.organization,
      memberIds: d.input.memberIds
    });

    let { gateway, scope } = await aiGatewayTenantService.ensure(d);
    let spendAlert = await gateway.spendAlert.update({
      ...scope,
      spendAlertId: d.spendAlert.id,
      thresholds: d.input.thresholds,
      notifyAdmins: d.input.notifyAdmins,
      memberRefs: d.input.memberIds,
      enabled: d.input.enabled
    });

    await Fabric.fire('ai_gateway.spend_alert.updated:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      spendAlert: toAuditSpendAlert(spendAlert),
      previousSpendAlert: toAuditSpendAlert(d.spendAlert)
    });

    return spendAlert;
  }

  async delete(d: {
    instance: ScopedInstance;
    spendAlert: AiGatewaySpendAlert;
    auditScope: AuditScope;
  }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);
    let spendAlert = await gateway.spendAlert.delete({
      ...scope,
      spendAlertId: d.spendAlert.id
    });

    await Fabric.fire('ai_gateway.spend_alert.deleted:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      spendAlert: toAuditSpendAlert(spendAlert)
    });

    return spendAlert;
  }

  async sendTest(d: {
    instance: ScopedInstance;
    spendAlert: AiGatewaySpendAlert;
    member: OrganizationMember | undefined;
  }) {
    if (!d.member) {
      throw new ServiceError(
        badRequestError({
          message:
            'A test alert goes to the member sending it, so it needs a signed-in member.'
        })
      );
    }

    let consumers = await aiGatewayConsumerService.findForRefs({
      instance: d.instance,
      refs: [d.spendAlert.consumerRef]
    });
    let consumer = consumers.get(d.spendAlert.consumerRef);
    let limit = d.spendAlert.limit;

    await notificationService.createNotification({
      organization: d.instance.organization,
      type: 'ai_gateway_spend_alert',
      onlyForMemberIds: [d.member.id],
      input: buildSpendAlertNotification({
        triggerId: null,
        spendAlertId: d.spendAlert.id,
        scope: d.spendAlert.scope,
        instance: d.instance,
        token: d.spendAlert.token,
        consumer: consumer && { id: consumer.id, name: consumer.name },
        threshold: Math.max(...d.spendAlert.thresholds),
        usedUsd: limit?.used ?? 0,
        limitUsd: limit?.amount ?? 0,
        windowEnd: limit?.resetsAt ?? new Date(),
        enforced: limit?.mode != 'monitor',
        test: true
      })
    });

    return d.spendAlert;
  }

  async findMembers(d: { instance: ScopedInstance; spendAlerts: AiGatewaySpendAlert[] }) {
    return await findAlertMembers({
      organization: d.instance.organization,
      memberIds: d.spendAlerts.flatMap(spendAlert => spendAlert.memberRefs)
    });
  }
}

export let aiGatewaySpendAlertService = Service.create(
  'aiGatewaySpendAlertService',
  () => new AiGatewaySpendAlertServiceImpl()
).build();
