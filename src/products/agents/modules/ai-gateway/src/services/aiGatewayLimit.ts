import { badRequestError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import type { OrganizationMember } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { toAuditLimit } from '../lib/audit';
import type { AiGateway, AiGatewayInput, AiGatewayLimit } from '../lib/client';
import { createGatewayPaginator } from '../lib/paginator';
import type { ScopedInstance } from '../lib/scope';
import { aiGatewayAlertRecipientService } from './aiGatewayAlertRecipient';
import { aiGatewayConsumerService } from './aiGatewayConsumer';
import { aiGatewayLimitAlertService } from './aiGatewayLimitAlert';
import { aiGatewayTenantService } from './aiGatewayTenant';
import { aiGatewayTokenService } from './aiGatewayToken';

type LimitInput = AiGatewayInput<AiGateway['limit']['create']>['input'];

export type AiGatewayLimitScope = NonNullable<
  AiGatewayInput<AiGateway['limit']['list']>['scopes']
>[number];

export type AiGatewayLimitMetric = NonNullable<
  AiGatewayInput<AiGateway['limit']['list']>['metrics']
>[number];

export type AiGatewayLimitMode = NonNullable<
  AiGatewayInput<AiGateway['limit']['list']>['modes']
>[number];

export let defaultAlertThresholds = [80, 100];

class AiGatewayLimitServiceImpl {
  list(d: {
    instance: ScopedInstance;
    scopes?: AiGatewayLimitScope[];
    tokenIds?: string[];
    consumerIds?: string[];
    metrics?: AiGatewayLimitMetric[];
    modes?: AiGatewayLimitMode[];
    ids?: string[];
  }) {
    return createGatewayPaginator(async page => {
      let consumerRefs = await aiGatewayConsumerService.resolveRefs({
        instance: d.instance,
        consumerIds: d.consumerIds
      });

      let { gateway, scope } = await aiGatewayTenantService.ensure(d);

      return await gateway.limit.list({
        ...scope,
        scopes: d.scopes,
        tokenIds: d.tokenIds,
        consumerRefs,
        metrics: d.metrics,
        modes: d.modes,
        ids: d.ids,
        ...page
      });
    });
  }

  async get(d: { instance: ScopedInstance; limitId: string }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    return await gateway.limit.get({ ...scope, limitId: d.limitId });
  }

  async create(d: {
    instance: ScopedInstance;
    auditScope: AuditScope;
    member?: OrganizationMember;
    input: LimitInput & {
      scope: AiGatewayLimitScope;
      tokenId?: string;
      consumerId?: string;
    };
  }) {
    let { scope: limitScope, tokenId, consumerId, ...input } = d.input;

    let owner = await this.resolveOwner({
      instance: d.instance,
      scope: limitScope,
      tokenId,
      consumerId
    });

    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let needsDefaultAlert =
      !!d.member &&
      owner.scope == 'instance' &&
      input.metric == 'spend_usd' &&
      !(await this.hasInstanceLimit({ instance: d.instance, metric: 'spend_usd' }));

    let limit = await gateway.limit.create({
      ...scope,
      owner,
      input,
      createdByRef: d.member?.id
    });

    await Fabric.fire('ai_gateway.limit.created:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      limit: toAuditLimit(limit)
    });

    if (needsDefaultAlert && d.member) {
      await aiGatewayLimitAlertService.create({
        instance: d.instance,
        auditScope: d.auditScope,
        member: d.member,
        input: { limitId: limit.id, thresholds: defaultAlertThresholds }
      });

      if (!(await aiGatewayAlertRecipientService.hasInstanceRecipients(d))) {
        await aiGatewayAlertRecipientService.create({
          instance: d.instance,
          auditScope: d.auditScope,
          createdByMemberId: d.member.id,
          input: { memberId: d.member.id }
        });
      }
    }

    return limit;
  }

  async update(d: {
    instance: ScopedInstance;
    limit: AiGatewayLimit;
    auditScope: AuditScope;
    input: {
      name?: string | null;
      amount?: number;
      interval?: LimitInput['interval'];
      mode?: LimitInput['mode'];
    };
  }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let limit = await gateway.limit.update({
      ...scope,
      limitId: d.limit.id,
      name: d.input.name,
      amount: d.input.amount,
      interval: d.input.interval,
      mode: d.input.mode
    });

    await Fabric.fire('ai_gateway.limit.updated:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      limit: toAuditLimit(limit),
      previousLimit: toAuditLimit(d.limit)
    });

    return limit;
  }

  async delete(d: {
    instance: ScopedInstance;
    limit: AiGatewayLimit;
    auditScope: AuditScope;
  }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let limit = await gateway.limit.delete({ ...scope, limitId: d.limit.id });

    await Fabric.fire('ai_gateway.limit.deleted:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      limit: toAuditLimit(limit)
    });

    return limit;
  }

  private async resolveOwner(d: {
    instance: ScopedInstance;
    scope: AiGatewayLimitScope;
    tokenId: string | undefined;
    consumerId: string | undefined;
  }) {
    if (d.scope == 'instance') {
      this.assertOnly(d, 'instance');

      return { scope: 'instance' as const };
    }

    if (d.scope == 'token') {
      this.assertOnly(d, 'token');

      let token = await aiGatewayTokenService.get({
        instance: d.instance,
        gatewayTokenId: d.tokenId!
      });

      return { scope: 'token' as const, tokenId: token.id };
    }

    this.assertOnly(d, 'consumer');

    let consumer = await aiGatewayConsumerService.ensure({
      instance: d.instance,
      consumerId: d.consumerId!
    });

    return { scope: 'consumer' as const, consumerRef: consumer.id };
  }

  private assertOnly(
    d: { tokenId: string | undefined; consumerId: string | undefined },
    scope: AiGatewayLimitScope
  ) {
    let problems = [
      scope != 'token' && d.tokenId ? 'token_id is only allowed for scope token' : null,
      scope != 'consumer' && d.consumerId
        ? 'consumer_id is only allowed for scope consumer'
        : null,
      scope == 'token' && !d.tokenId ? 'token_id is required for scope token' : null,
      scope == 'consumer' && !d.consumerId
        ? 'consumer_id is required for scope consumer'
        : null
    ].filter((problem): problem is string => !!problem);

    if (problems.length) {
      throw new ServiceError(badRequestError({ message: `${problems.join('. ')}.` }));
    }
  }

  private async hasInstanceLimit(d: {
    instance: ScopedInstance;
    metric: AiGatewayLimitMetric;
  }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let existing = await gateway.limit.list({
      ...scope,
      scopes: ['instance'],
      metrics: [d.metric],
      limit: 1,
      order: 'asc'
    });

    return existing.items.length > 0;
  }
}

export let aiGatewayLimitService = Service.create(
  'aiGatewayLimitService',
  () => new AiGatewayLimitServiceImpl()
).build();
