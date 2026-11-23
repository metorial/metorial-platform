import { Service } from '@lowerdeck/service';
import type { AiGatewayLimitUsage, AiGatewayLimitUsageRead } from '../lib/client';
import type { ScopedInstance } from '../lib/scope';
import { aiGatewayTenantService } from './aiGatewayTenant';

export class AiGatewayLimitUsageLookup {
  constructor(private readonly read: AiGatewayLimitUsageRead) {}

  get instance(): AiGatewayLimitUsage[] {
    return this.read.instance;
  }

  get project(): AiGatewayLimitUsage[] {
    return this.read.project;
  }

  token(id: string): AiGatewayLimitUsage[] {
    return this.read.tokens[id] ?? [];
  }

  consumer(ref: string): AiGatewayLimitUsage[] {
    return this.read.consumers[ref] ?? [];
  }
}

class AiGatewayLimitUsageServiceImpl {
  async read(d: { instance: ScopedInstance; tokenIds?: string[]; consumerRefs?: string[] }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let read = await gateway.limits.usage({
      ...scope,
      tokenIds: d.tokenIds && [...new Set(d.tokenIds)],
      consumerRefs: d.consumerRefs && [...new Set(d.consumerRefs)]
    });

    return new AiGatewayLimitUsageLookup(read);
  }

  async forTokens(d: { instance: ScopedInstance; gatewayTokens: { id: string }[] }) {
    return await this.read({
      instance: d.instance,
      tokenIds: d.gatewayTokens.map(token => token.id)
    });
  }
}

export let aiGatewayLimitUsageService = Service.create(
  'aiGatewayLimitUsageService',
  () => new AiGatewayLimitUsageServiceImpl()
).build();
