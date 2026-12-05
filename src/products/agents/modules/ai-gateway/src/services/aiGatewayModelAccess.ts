import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import type { OrganizationMember } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { toAuditModelAccessPolicy, toAuditModelAccessRule } from '../lib/audit';
import type { AiGateway, AiGatewayInput, AiGatewayModelAccessRule } from '../lib/client';
import { createGatewayPaginator } from '../lib/paginator';
import { resolveRulesetOwner, type AiGatewayRulesetOwnerInput } from '../lib/rulesetOwner';
import type { ScopedInstance } from '../lib/scope';
import { aiGatewayTenantService } from './aiGatewayTenant';
import { aiGatewayTokenService } from './aiGatewayToken';

type ListRulesInput = AiGatewayInput<AiGateway['modelAccess']['listRules']>;

export type AiGatewayModelAccessTargetKind = NonNullable<
  ListRulesInput['targetKinds']
>[number];

export type AiGatewayModelAccessEffect = NonNullable<ListRulesInput['effects']>[number];

export type AiGatewayModelAccessDefault = NonNullable<
  AiGatewayInput<AiGateway['modelAccess']['updatePolicy']>['modelDefault']
>;

export type AiGatewayModelAccessRuleInput = AiGatewayInput<
  AiGateway['modelAccess']['setRules']
>['rules'][number];

export type AiGatewayModelAccessOwner = AiGatewayRulesetOwnerInput;

class AiGatewayModelAccessServiceImpl {
  async getPolicy(d: { instance: ScopedInstance; owner: AiGatewayModelAccessOwner }) {
    let owner = await resolveRulesetOwner({ instance: d.instance, owner: d.owner });
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    return await gateway.modelAccess.getPolicy({ ...scope, owner });
  }

  async updatePolicy(d: {
    instance: ScopedInstance;
    auditScope: AuditScope;
    owner: AiGatewayModelAccessOwner;
    input: {
      modelDefault?: AiGatewayModelAccessDefault | null;
      providerDefault?: AiGatewayModelAccessDefault | null;
    };
  }) {
    let owner = await resolveRulesetOwner({ instance: d.instance, owner: d.owner });
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let previous = await gateway.modelAccess.getPolicy({ ...scope, owner });
    let policy = await gateway.modelAccess.updatePolicy({
      ...scope,
      owner,
      modelDefault: d.input.modelDefault,
      providerDefault: d.input.providerDefault
    });

    await Fabric.fire('ai_gateway.model_access_policy.updated:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      policy: toAuditModelAccessPolicy(policy),
      previousPolicy: toAuditModelAccessPolicy(previous)
    });

    return policy;
  }

  listRules(d: {
    instance: ScopedInstance;
    owner?: AiGatewayModelAccessOwner;
    targetKinds?: AiGatewayModelAccessTargetKind[];
    effects?: AiGatewayModelAccessEffect[];
    search?: string;
    ids?: string[];
  }) {
    return createGatewayPaginator(async page => {
      let owner =
        d.owner && (await resolveRulesetOwner({ instance: d.instance, owner: d.owner }));

      let { gateway, scope } = await aiGatewayTenantService.ensure(d);

      return await gateway.modelAccess.listRules({
        ...scope,
        owner,
        targetKinds: d.targetKinds,
        effects: d.effects,
        search: d.search,
        ids: d.ids,
        ...page
      });
    });
  }

  async getRule(d: { instance: ScopedInstance; ruleId: string }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    return await gateway.modelAccess.getRule({ ...scope, ruleId: d.ruleId });
  }

  async setRules(d: {
    instance: ScopedInstance;
    auditScope: AuditScope;
    member?: OrganizationMember;
    owner: AiGatewayModelAccessOwner;
    rules: AiGatewayModelAccessRuleInput[];
  }) {
    let owner = await resolveRulesetOwner({ instance: d.instance, owner: d.owner });
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let batch = await gateway.modelAccess.setRules({
      ...scope,
      owner,
      rules: d.rules,
      createdByRef: d.member?.id
    });

    for (let rule of batch.rules) {
      if (!rule.previous) {
        await Fabric.fire('ai_gateway.model_access_rule.created:after', {
          auditScope: d.auditScope,
          instance: d.instance,
          rule: toAuditModelAccessRule(rule)
        });
        continue;
      }

      if (
        rule.previous.effect == rule.effect &&
        rule.previous.enforced == rule.enforced &&
        rule.previous.note == rule.note
      ) {
        continue;
      }

      await Fabric.fire('ai_gateway.model_access_rule.updated:after', {
        auditScope: d.auditScope,
        instance: d.instance,
        rule: toAuditModelAccessRule(rule),
        previousRule: toAuditModelAccessRule({ ...rule, ...rule.previous })
      });
    }

    return batch;
  }

  async updateRule(d: {
    instance: ScopedInstance;
    auditScope: AuditScope;
    rule: AiGatewayModelAccessRule;
    input: { effect?: AiGatewayModelAccessEffect; enforced?: boolean; note?: string | null };
  }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let rule = await gateway.modelAccess.updateRule({
      ...scope,
      ruleId: d.rule.id,
      effect: d.input.effect,
      enforced: d.input.enforced,
      note: d.input.note
    });

    await Fabric.fire('ai_gateway.model_access_rule.updated:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      rule: toAuditModelAccessRule(rule),
      previousRule: toAuditModelAccessRule(d.rule)
    });

    return rule;
  }

  async deleteRules(d: {
    instance: ScopedInstance;
    auditScope: AuditScope;
    ruleIds: string[];
  }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let rules = await gateway.modelAccess.deleteRules({ ...scope, ruleIds: d.ruleIds });

    for (let rule of rules) {
      await Fabric.fire('ai_gateway.model_access_rule.deleted:after', {
        auditScope: d.auditScope,
        instance: d.instance,
        rule: toAuditModelAccessRule(rule)
      });
    }

    return rules;
  }

  async searchTargets(d: {
    instance: ScopedInstance;
    query?: string;
    kinds?: AiGatewayModelAccessTargetKind[];
    limit?: number;
  }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    return await gateway.modelAccess.searchTargets({
      ...scope,
      query: d.query,
      kinds: d.kinds,
      limit: d.limit
    });
  }

  async evaluate(d: { instance: ScopedInstance; tokenId: string; model: string }) {
    let token = await aiGatewayTokenService.get({
      instance: d.instance,
      gatewayTokenId: d.tokenId
    });
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    return await gateway.modelAccess.evaluate({ ...scope, tokenId: token.id, model: d.model });
  }
}

export let aiGatewayModelAccessService = Service.create(
  'aiGatewayModelAccessService',
  () => new AiGatewayModelAccessServiceImpl()
).build();
