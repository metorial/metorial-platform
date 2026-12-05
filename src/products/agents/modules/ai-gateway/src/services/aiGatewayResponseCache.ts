import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import { Fabric } from '@metorial/fabric';
import type { ScopedInstance } from '../lib/scope';
import { aiGatewayTenantService } from './aiGatewayTenant';

class AiGatewayResponseCacheServiceImpl {
  async purge(d: { instance: ScopedInstance; auditScope: AuditScope; tokenId?: string }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let result = await gateway.responseCache.purge({ ...scope, tokenId: d.tokenId });

    await Fabric.fire('ai_gateway.cache.purged:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      tokenId: d.tokenId ?? null,
      purged: result.purged
    });

    return result;
  }
}

export let aiGatewayResponseCacheService = Service.create(
  'aiGatewayResponseCacheService',
  () => new AiGatewayResponseCacheServiceImpl()
).build();
