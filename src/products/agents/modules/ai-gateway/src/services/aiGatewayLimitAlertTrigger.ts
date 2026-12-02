import { Service } from '@lowerdeck/service';
import { createGatewayPaginator } from '../lib/paginator';
import type { ScopedInstance } from '../lib/scope';
import { aiGatewayTenantService } from './aiGatewayTenant';

class AiGatewayLimitAlertTriggerServiceImpl {
  list(d: {
    instance: ScopedInstance;
    ids?: string[];
    limitAlertIds?: string[];
    delivered?: boolean;
    from?: Date;
    to?: Date;
  }) {
    return createGatewayPaginator(async page => {
      let { gateway, scope } = await aiGatewayTenantService.ensure(d);

      return await gateway.limitAlertTrigger.list({
        ...scope,
        ids: d.ids,
        limitAlertIds: d.limitAlertIds,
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
