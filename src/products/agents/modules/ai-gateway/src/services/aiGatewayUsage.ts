import { Service } from '@lowerdeck/service';
import type { UsageFilter } from '@mtsrc/ai-gateway-spec';
import type { AiGateway, AiGatewayInput } from '../lib/client';
import type { ScopedInstance } from '../lib/scope';
import { aiGatewayConsumerService } from './aiGatewayConsumer';
import { aiGatewayTenantService } from './aiGatewayTenant';

export type AiGatewayUsageFilter = Omit<UsageFilter, 'consumerRefs'> & {
  consumerIds?: string[];
};

type WithUsageFilter<F extends (input: any) => any> = Omit<AiGatewayInput<F>, 'filter'> & {
  filter: AiGatewayUsageFilter;
};

export type AiGatewayUsageBreakdown = Awaited<
  ReturnType<AiGateway['inferenceLog']['usageBreakdown']>
>;

export type AiGatewayUsageTimeline = Awaited<
  ReturnType<AiGateway['inferenceLog']['usageTimeline']>
>;

class AiGatewayUsageServiceImpl {
  async breakdown(d: {
    instance: ScopedInstance;
    input: WithUsageFilter<AiGateway['inferenceLog']['usageBreakdown']>;
  }): Promise<AiGatewayUsageBreakdown> {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    return await gateway.inferenceLog.usageBreakdown({
      ...d.input,
      ...scope,
      filter: await this.resolveFilter(d)
    });
  }

  async timeline(d: {
    instance: ScopedInstance;
    input: WithUsageFilter<AiGateway['inferenceLog']['usageTimeline']>;
  }): Promise<AiGatewayUsageTimeline> {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    return await gateway.inferenceLog.usageTimeline({
      ...d.input,
      ...scope,
      filter: await this.resolveFilter(d)
    });
  }

  private async resolveFilter(d: {
    instance: ScopedInstance;
    input: { filter: AiGatewayUsageFilter };
  }): Promise<UsageFilter> {
    let { consumerIds, ...filter } = d.input.filter;

    return {
      ...filter,
      consumerRefs: await aiGatewayConsumerService.resolveRefs({
        instance: d.instance,
        consumerIds
      })
    };
  }
}

export let aiGatewayUsageService = Service.create(
  'aiGatewayUsageService',
  () => new AiGatewayUsageServiceImpl()
).build();
