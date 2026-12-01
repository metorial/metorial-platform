import { forbiddenError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import { Fabric } from '@metorial/fabric';
import { flagService } from '@metorial/module-flags';
import { aiGatewaySettings } from '../env';
import { toAuditConfig } from '../lib/audit';
import type { AiGateway, AiGatewayInput } from '../lib/client';
import { withOptionalLimitIds, type AiGatewayLimitInput } from '../lib/limits';
import type { ScopedInstance } from '../lib/scope';
import { aiGatewayGuardrailService } from './aiGatewayGuardrail';
import { aiGatewayLimitUsageService } from './aiGatewayLimitUsage';
import { aiGatewayTenantService } from './aiGatewayTenant';

class AiGatewayConfigServiceImpl {
  async get(d: { instance: ScopedInstance }) {
    let [config, limitUsage] = await Promise.all([
      this.load(d),
      aiGatewayLimitUsageService.read(d)
    ]);

    return {
      ...config,
      limitUsage,
      inferenceUrl: aiGatewaySettings.publicInferenceUrl ?? null
    };
  }

  private async load(d: { instance: ScopedInstance }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let [instance, project] = await Promise.all([
      gateway.instance.get(scope),
      gateway.project.get({
        organizationId: scope.organizationId,
        projectId: d.instance.project.id
      })
    ]);

    return { instance, project };
  }

  async update(d: {
    instance: ScopedInstance;
    auditScope: AuditScope;
    input: Pick<
      AiGatewayInput<AiGateway['instance']['upsert']>,
      'logRetentionDays' | 'settings'
    > & { limits?: AiGatewayLimitInput[] };
  }) {
    if (d.input.settings?.caching?.enabled) {
      let cachingEnabled = await flagService.isFlagEnabledForScope({
        organization: d.instance.organization,
        project: d.instance.project,
        flag: 'ai-gateway-caching'
      });
      if (!cachingEnabled) {
        throw new ServiceError(
          forbiddenError({
            message: 'Response caching is not available for this organization.'
          })
        );
      }
    }

    await aiGatewayGuardrailService.assertAvailableFor({
      instance: d.instance,
      policy: d.input.settings?.guardrails
    });

    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let { instance: previous, project } = await this.load(d);
    let instance = await gateway.instance.upsert({
      organizationId: scope.organizationId,
      projectId: d.instance.project.id,
      ref: d.instance.id,
      name: d.instance.name,
      logRetentionDays: d.input.logRetentionDays,
      settings: d.input.settings,
      limits: withOptionalLimitIds(d.input.limits)
    });

    await Fabric.fire('ai_gateway.config.updated:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      config: toAuditConfig(instance),
      previousConfig: toAuditConfig(previous)
    });

    let limitUsage = await aiGatewayLimitUsageService.read(d);

    return {
      instance,
      project,
      limitUsage,
      inferenceUrl: aiGatewaySettings.publicInferenceUrl ?? null
    };
  }
}

export let aiGatewayConfigService = Service.create(
  'aiGatewayConfigService',
  () => new AiGatewayConfigServiceImpl()
).build();
