import { forbiddenError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import type { OrganizationMember } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { flagService } from '@metorial/module-flags';
import { toAuditRuleset } from '../lib/audit';
import type { AiGateway, AiGatewayInput, AiGatewayRuleset } from '../lib/client';
import { createGatewayPaginator } from '../lib/paginator';
import { resolveRulesetOwner, type AiGatewayRulesetOwnerInput } from '../lib/rulesetOwner';
import type { ScopedInstance } from '../lib/scope';
import { aiGatewayGuardrailService } from './aiGatewayGuardrail';
import { aiGatewayTenantService } from './aiGatewayTenant';

type ConfigInput = AiGatewayInput<AiGateway['ruleset']['create']>['config'];

type ConfigUpdateInput = AiGatewayInput<AiGateway['ruleset']['update']>['config'];

class AiGatewayRulesetServiceImpl {
  list(d: { instance: ScopedInstance; ids?: string[]; search?: string }) {
    return createGatewayPaginator(async page => {
      let { gateway, scope } = await aiGatewayTenantService.ensure(d);

      return await gateway.ruleset.list({ ...scope, ids: d.ids, search: d.search, ...page });
    });
  }

  async get(d: { instance: ScopedInstance; rulesetId: string }) {
    let ruleset = await this.find({
      instance: d.instance,
      owner: { scope: 'ruleset', rulesetId: d.rulesetId }
    });
    if (!ruleset) throw new ServiceError(notFoundError('ai_gateway_ruleset', d.rulesetId));

    return ruleset;
  }

  // Custom and global rulesets are created lazily, so a missing one is not an error.
  async find(d: { instance: ScopedInstance; owner: AiGatewayRulesetOwnerInput }) {
    let owner = await resolveRulesetOwner(d);
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    return await gateway.ruleset.get({ ...scope, owner });
  }

  async create(d: {
    instance: ScopedInstance;
    auditScope: AuditScope;
    member?: OrganizationMember;
    input: { name: string; description?: string | null; config?: ConfigInput };
  }) {
    await this.assertConfigAllowed({ instance: d.instance, config: d.input.config });

    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let ruleset = await gateway.ruleset.create({
      ...scope,
      name: d.input.name,
      description: d.input.description,
      config: d.input.config,
      createdByRef: d.member?.id
    });

    await Fabric.fire('ai_gateway.ruleset.created:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      ruleset: toAuditRuleset(ruleset)
    });

    return ruleset;
  }

  async update(d: {
    instance: ScopedInstance;
    auditScope: AuditScope;
    owner: AiGatewayRulesetOwnerInput;
    input: { name?: string; description?: string | null; config?: ConfigUpdateInput };
  }) {
    await this.assertConfigAllowed({ instance: d.instance, config: d.input.config });

    let previous = await this.find(d);
    let owner = await resolveRulesetOwner(d);
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let ruleset = await gateway.ruleset.update({
      ...scope,
      owner,
      name: d.input.name,
      description: d.input.description,
      config: d.input.config
    });

    if (previous) {
      await Fabric.fire('ai_gateway.ruleset.updated:after', {
        auditScope: d.auditScope,
        instance: d.instance,
        ruleset: toAuditRuleset(ruleset),
        previousRuleset: toAuditRuleset(previous)
      });
    } else {
      await Fabric.fire('ai_gateway.ruleset.created:after', {
        auditScope: d.auditScope,
        instance: d.instance,
        ruleset: toAuditRuleset(ruleset)
      });
    }

    return ruleset;
  }

  async archive(d: {
    instance: ScopedInstance;
    auditScope: AuditScope;
    ruleset: AiGatewayRuleset;
  }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let ruleset = await gateway.ruleset.archive({ ...scope, rulesetId: d.ruleset.id });

    await Fabric.fire('ai_gateway.ruleset.archived:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      ruleset: toAuditRuleset(ruleset)
    });

    return ruleset;
  }

  async reorder(d: {
    instance: ScopedInstance;
    ruleset: AiGatewayRuleset;
    beforeRulesetId?: string;
    afterRulesetId?: string;
  }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    return await gateway.ruleset.reorder({
      ...scope,
      rulesetId: d.ruleset.id,
      beforeRulesetId: d.beforeRulesetId,
      afterRulesetId: d.afterRulesetId
    });
  }

  async assertConfigAllowed(d: {
    instance: ScopedInstance;
    config: ConfigInput | ConfigUpdateInput | undefined;
  }) {
    if (d.config?.responseCache?.enabled) {
      let enabled = await flagService.isFlagEnabledForScope({
        organization: d.instance.organization,
        project: d.instance.project,
        flag: 'ai-gateway-caching'
      });
      if (!enabled) {
        throw new ServiceError(
          forbiddenError({
            message: 'Response caching is not available for this organization.'
          })
        );
      }
    }

    await aiGatewayGuardrailService.assertAvailableFor({
      instance: d.instance,
      policy: d.config?.guardrails
    });
  }
}

export let aiGatewayRulesetService = Service.create(
  'aiGatewayRulesetService',
  () => new AiGatewayRulesetServiceImpl()
).build();
