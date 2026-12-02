import { badRequestError, ServiceError, tooManyRequestsError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import { db, type OrganizationMember } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { notificationService } from '@metorial/module-organization';
import { toAuditLimitAlert } from '../lib/audit';
import type { AiGateway, AiGatewayInput, AiGatewayLimitAlert } from '../lib/client';
import { assertAlertMembers, findAlertMembers } from '../lib/alertMembers';
import { buildLimitAlertNotification } from '../lib/limitAlertNotification';
import { createGatewayPaginator } from '../lib/paginator';
import type { ScopedInstance } from '../lib/scope';
import { aiGatewayConsumerService } from './aiGatewayConsumer';
import { aiGatewayTenantService } from './aiGatewayTenant';

let testSendWindowMs = 60_000;

export type AiGatewayLimitAlertStatus = 'active' | 'disabled' | 'no_recipients';

type ListInput = AiGatewayInput<AiGateway['limitAlert']['list']>;

class AiGatewayLimitAlertServiceImpl {
  list(d: {
    instance: ScopedInstance;
    scopes?: ListInput['scopes'];
    limitId?: string;
    tokenId?: string;
    consumerId?: string;
    enabled?: boolean;
    memberId?: string;
    ids?: string[];
  }) {
    return createGatewayPaginator(async page => {
      let consumerRef = d.consumerId
        ? await aiGatewayConsumerService.resolveRef({
            instance: d.instance,
            consumerId: d.consumerId
          })
        : undefined;

      let { gateway, scope } = await aiGatewayTenantService.ensure(d);

      return await gateway.limitAlert.list({
        ...scope,
        scopes: d.scopes,
        limitId: d.limitId,
        tokenId: d.tokenId,
        consumerRef,
        enabled: d.enabled,
        memberRef: d.memberId,
        ids: d.ids,
        ...page
      });
    });
  }

  async get(d: { instance: ScopedInstance; limitAlertId: string }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    return await gateway.limitAlert.get({ ...scope, limitAlertId: d.limitAlertId });
  }

  async create(d: {
    instance: ScopedInstance;
    auditScope: AuditScope;
    member?: OrganizationMember;
    input: {
      limitId: string;
      name?: string | null;
      thresholds: number[];
      enabled?: boolean;
      memberIds?: string[];
    };
  }) {
    await assertAlertMembers({
      organization: d.instance.organization,
      memberIds: d.input.memberIds
    });

    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let alert = await gateway.limitAlert.create({
      ...scope,
      limitId: d.input.limitId,
      name: d.input.name,
      thresholds: d.input.thresholds,
      enabled: d.input.enabled,
      memberRefs: d.input.memberIds,
      createdByRef: d.member?.id
    });

    await Fabric.fire('ai_gateway.limit_alert.created:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      limitAlert: toAuditLimitAlert(alert)
    });

    return alert;
  }

  async update(d: {
    instance: ScopedInstance;
    limitAlert: AiGatewayLimitAlert;
    auditScope: AuditScope;
    input: { name?: string | null; thresholds?: number[]; enabled?: boolean };
  }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let alert = await gateway.limitAlert.update({
      ...scope,
      limitAlertId: d.limitAlert.id,
      name: d.input.name,
      thresholds: d.input.thresholds,
      enabled: d.input.enabled
    });

    await Fabric.fire('ai_gateway.limit_alert.updated:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      limitAlert: toAuditLimitAlert(alert),
      previousLimitAlert: toAuditLimitAlert(d.limitAlert)
    });

    return alert;
  }

  async delete(d: {
    instance: ScopedInstance;
    limitAlert: AiGatewayLimitAlert;
    auditScope: AuditScope;
  }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let alert = await gateway.limitAlert.delete({
      ...scope,
      limitAlertId: d.limitAlert.id
    });

    await Fabric.fire('ai_gateway.limit_alert.deleted:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      limitAlert: toAuditLimitAlert(alert)
    });

    return alert;
  }

  async sendTest(d: {
    instance: ScopedInstance;
    limitAlert: AiGatewayLimitAlert;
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

    let dedupeKey = [
      'ai_gateway.limit_alert.test',
      d.limitAlert.id,
      d.member.id,
      Math.floor(Date.now() / testSendWindowMs)
    ].join(':');

    let recentlySent = await db.organizationNotification.findUnique({
      where: {
        organizationOid_dedupeKey: {
          organizationOid: d.instance.organization.oid,
          dedupeKey
        }
      },
      select: { oid: true }
    });
    if (recentlySent) {
      throw new ServiceError(
        tooManyRequestsError({
          message: 'A test notification for this alert was just sent. Try again in a minute.'
        })
      );
    }

    let limit = d.limitAlert.limit;
    let consumers = await aiGatewayConsumerService.findForRefs({
      instance: d.instance,
      refs: [limit.consumerRef]
    });
    let consumer = consumers.get(limit.consumerRef);

    await notificationService.createNotification({
      organization: d.instance.organization,
      type: 'ai_gateway_limit_alert',
      onlyForMemberIds: [d.member.id],
      dedupeKey,
      input: buildLimitAlertNotification({
        triggerId: null,
        limitAlertId: d.limitAlert.id,
        limitId: limit.id,
        limitName: limit.name,
        scope: limit.scope,
        instance: d.instance,
        token: limit.token,
        consumer: consumer && { id: consumer.id, name: consumer.name },
        metric: limit.metric,
        threshold: Math.max(...d.limitAlert.thresholds),
        used: limit.usage?.used ?? 0,
        amount: limit.amount,
        windowEnd: limit.usage ? new Date(limit.usage.resetsAt) : new Date(),
        enforced: limit.mode == 'enforce',
        test: true
      })
    });

    return d.limitAlert;
  }

  async findMembers(d: { instance: ScopedInstance; limitAlerts: AiGatewayLimitAlert[] }) {
    return await findAlertMembers({
      organization: d.instance.organization,
      memberIds: d.limitAlerts.flatMap(alert => alert.memberRefs)
    });
  }

  status(d: {
    limitAlert: Pick<AiGatewayLimitAlert, 'enabled' | 'recipientCount'>;
    hasInstanceRecipients: boolean;
  }): AiGatewayLimitAlertStatus {
    if (!d.limitAlert.enabled) return 'disabled';
    if (!d.limitAlert.recipientCount && !d.hasInstanceRecipients) return 'no_recipients';

    return 'active';
  }
}

export let aiGatewayLimitAlertService = Service.create(
  'aiGatewayLimitAlertService',
  () => new AiGatewayLimitAlertServiceImpl()
).build();
