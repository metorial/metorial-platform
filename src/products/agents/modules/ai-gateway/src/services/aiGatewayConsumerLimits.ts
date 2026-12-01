import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import { consumerService } from '@metorial/module-consumer-core';
import { Fabric } from '@metorial/fabric';
import { toAuditConsumerLimits } from '../lib/audit';
import { withLimitIds, type AiGatewayLimitInput } from '../lib/limits';
import type { ScopedInstance } from '../lib/scope';
import { aiGatewayConsumerService } from './aiGatewayConsumer';
import { aiGatewayLimitUsageService } from './aiGatewayLimitUsage';
import { aiGatewayTenantService } from './aiGatewayTenant';

class AiGatewayConsumerLimitsServiceImpl {
  async get(d: { instance: ScopedInstance; consumerId: string }) {
    let consumer = await consumerService.getConsumerById(d);
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let [consumerLimits, limitUsage] = await Promise.all([
      gateway.consumerLimits.get({ ...scope, consumerRef: consumer.id }),
      aiGatewayLimitUsageService.read({ instance: d.instance, consumerRefs: [consumer.id] })
    ]);

    return { consumer, consumerLimits, limitUsage: limitUsage.consumer(consumer.id) };
  }

  async set(d: {
    instance: ScopedInstance;
    consumerId: string;
    auditScope: AuditScope;
    limits: AiGatewayLimitInput[];
  }) {
    let consumer = await aiGatewayConsumerService.ensure(d);
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let previous = await gateway.consumerLimits.get({ ...scope, consumerRef: consumer.id });
    let consumerLimits = await gateway.consumerLimits.set({
      ...scope,
      consumerRef: consumer.id,
      limits: withLimitIds(d.limits)
    });

    await Fabric.fire('ai_gateway.consumer_limits.updated:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      consumerLimits: toAuditConsumerLimits(consumerLimits),
      previousConsumerLimits: toAuditConsumerLimits(previous)
    });

    let limitUsage = await aiGatewayLimitUsageService.read({
      instance: d.instance,
      consumerRefs: [consumer.id]
    });

    return { consumer, consumerLimits, limitUsage: limitUsage.consumer(consumer.id) };
  }
}

export let aiGatewayConsumerLimitsService = Service.create(
  'aiGatewayConsumerLimitsService',
  () => new AiGatewayConsumerLimitsServiceImpl()
).build();
