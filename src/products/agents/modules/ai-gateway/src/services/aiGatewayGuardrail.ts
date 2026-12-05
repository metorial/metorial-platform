import { forbiddenError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import { flagService } from '@metorial/module-flags';
import type { AiGateway, AiGatewayInput } from '../lib/client';
import type { ScopedInstance } from '../lib/scope';
import { aiGatewayTenantService } from './aiGatewayTenant';

class AiGatewayGuardrailServiceImpl {
  async test(d: {
    instance: ScopedInstance;
    input: AiGatewayInput<AiGateway['guardrail']['test']>;
  }) {
    await this.assertAvailable(d);

    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    return await gateway.guardrail.test({ ...d.input, ...scope });
  }

  // Clearing a policy (`null`) stays possible without the flag.
  async assertAvailableFor(d: {
    instance: ScopedInstance;
    policy: object | null | undefined;
  }) {
    if (d.policy) await this.assertAvailable(d);
  }

  private async assertAvailable(d: { instance: ScopedInstance }) {
    let enabled = await flagService.isFlagEnabledForScope({
      organization: d.instance.organization,
      project: d.instance.project,
      flag: 'ai-gateway-guardrails'
    });
    if (!enabled) {
      throw new ServiceError(
        forbiddenError({ message: 'Guardrails are not available for this organization.' })
      );
    }
  }
}

export let aiGatewayGuardrailService = Service.create(
  'aiGatewayGuardrailService',
  () => new AiGatewayGuardrailServiceImpl()
).build();
