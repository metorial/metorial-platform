import { Service } from '@lowerdeck/service';
import type { AiGatewayLimitUsage, AiGatewayLimitUsageRead } from '../lib/client';
import type { ScopedInstance } from '../lib/scope';
import { aiGatewayTenantService } from './aiGatewayTenant';

export class AiGatewayLimitUsageLookup {
  constructor(private readonly read: AiGatewayLimitUsageRead) {}

  get project(): AiGatewayLimitUsage[] {
    return this.read.project;
  }

  limit(id: string): AiGatewayLimitUsage | null {
    return this.read.limits[id] ?? null;
  }
}

class AiGatewayLimitUsageServiceImpl {
  async read(d: { instance: ScopedInstance; limitIds?: string[] }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let read = await gateway.limits.usage({
      ...scope,
      limitIds: d.limitIds && [...new Set(d.limitIds)]
    });

    return new AiGatewayLimitUsageLookup(read);
  }
}

export let aiGatewayLimitUsageService = Service.create(
  'aiGatewayLimitUsageService',
  () => new AiGatewayLimitUsageServiceImpl()
).build();
