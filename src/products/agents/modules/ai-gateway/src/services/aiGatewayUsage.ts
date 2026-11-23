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

    let breakdown = await gateway.inferenceLog.usageBreakdown({
      ...d.input,
      ...scope,
      filter: await this.resolveFilter(d)
    });
    if (breakdown.groupBy != 'consumer') return breakdown;

    let labels = await this.consumerLabels({
      instance: d.instance,
      keys: breakdown.rows.map(row => row.key)
    });

    return {
      ...breakdown,
      rows: breakdown.rows.map(row => ({ ...row, label: labels(row.key) ?? row.label }))
    };
  }

  async timeline(d: {
    instance: ScopedInstance;
    input: WithUsageFilter<AiGateway['inferenceLog']['usageTimeline']>;
  }): Promise<AiGatewayUsageTimeline> {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let timeline = await gateway.inferenceLog.usageTimeline({
      ...d.input,
      ...scope,
      filter: await this.resolveFilter(d)
    });
    if (timeline.groupBy != 'consumer') return timeline;

    let labels = await this.consumerLabels({
      instance: d.instance,
      keys: timeline.keys.map(entry => entry.key)
    });

    return {
      ...timeline,
      keys: timeline.keys.map(entry => ({ ...entry, label: labels(entry.key) ?? entry.label }))
    };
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

  // The gateway labels everything it owns; consumers live in the core database.
  private async consumerLabels(d: { instance: ScopedInstance; keys: (string | null)[] }) {
    let consumers = await aiGatewayConsumerService.findForRefs({
      instance: d.instance,
      refs: d.keys
    });

    return (key: string | null) => consumers.get(key)?.name ?? null;
  }
}

export let aiGatewayUsageService = Service.create(
  'aiGatewayUsageService',
  () => new AiGatewayUsageServiceImpl()
).build();
