import { Service } from '@lowerdeck/service';
import { createGatewayPaginator } from '../lib/paginator';
import type { ScopedInstance } from '../lib/scope';
import { aiGatewayTenantService } from './aiGatewayTenant';

class AiGatewayLimitAlertTriggerServiceImpl {
  list(d: {
    instance: ScopedInstance;
    limitAlertId?: string;
    delivered?: boolean;
    from?: Date;
    to?: Date;
  }) {
    return createGatewayPaginator(async page => {
      let { gateway, scope } = await aiGatewayTenantService.ensure(d);

      return await gateway.limitAlertTrigger.list({
        ...scope,
        limitAlertId: d.limitAlertId,
        delivered: d.delivered,
        from: d.from,
        to: d.to,
        ...page
      });
    });
  }
}

export let aiGatewayLimitAlertTriggerService = Service.create(
  'aiGatewayLimitAlertTriggerService',
  () => new AiGatewayLimitAlertTriggerServiceImpl()
).build();
