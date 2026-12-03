import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import type { OrganizationMember } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { toAuditLimit } from '../lib/audit';
import type { AiGateway, AiGatewayInput, AiGatewayLimit } from '../lib/client';
import { createGatewayPaginator } from '../lib/paginator';
import { resolveRulesetOwner, type AiGatewayRulesetOwnerInput } from '../lib/rulesetOwner';
import type { ScopedInstance } from '../lib/scope';
import { aiGatewayAlertRecipientService } from './aiGatewayAlertRecipient';
import { aiGatewayLimitAlertService } from './aiGatewayLimitAlert';
import { aiGatewayTenantService } from './aiGatewayTenant';

type LimitInput = AiGatewayInput<AiGateway['limit']['create']>['input'];

export type AiGatewayLimitPool = NonNullable<
  AiGatewayInput<AiGateway['limit']['list']>['pools']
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
    owner?: AiGatewayRulesetOwnerInput;
    metrics?: AiGatewayLimitMetric[];
    modes?: AiGatewayLimitMode[];
    pools?: AiGatewayLimitPool[];
    ids?: string[];
  }) {
    return createGatewayPaginator(async page => {
      let owner =
        d.owner && (await resolveRulesetOwner({ instance: d.instance, owner: d.owner }));

      let { gateway, scope } = await aiGatewayTenantService.ensure(d);

      return await gateway.limit.list({
        ...scope,
        owner,
        metrics: d.metrics,
        modes: d.modes,
        pools: d.pools,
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
    owner: AiGatewayRulesetOwnerInput;
    input: LimitInput;
  }) {
    let { input } = d;

    let owner = await resolveRulesetOwner({ instance: d.instance, owner: d.owner });

    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let needsDefaultAlert =
      !!d.member &&
      owner.scope == 'instance' &&
      input.metric == 'spend_usd' &&
      input.pool == 'shared' &&
      !(await this.hasSharedInstanceSpendLimit({ instance: d.instance }));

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
      enforced?: boolean;
    };
  }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let limit = await gateway.limit.update({
      ...scope,
      limitId: d.limit.id,
      name: d.input.name,
      amount: d.input.amount,
      interval: d.input.interval,
      mode: d.input.mode,
      enforced: d.input.enforced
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

  private async hasSharedInstanceSpendLimit(d: { instance: ScopedInstance }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let existing = await gateway.limit.list({
      ...scope,
      owner: { scope: 'instance' },
      metrics: ['spend_usd'],
      pools: ['shared'],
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
