import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import { aiGatewayLimitType } from '../../types';
import {
  aiGatewayConsumerSchema,
  aiGatewayLimitIntervalSchema,
  aiGatewayLimitMetricSchema,
  aiGatewayLimitModeSchema,
  aiGatewayLimitScopeSchema,
  aiGatewayLimitTokenSchema,
  aiGatewayLimitUsageFields,
  presentAiGatewayConsumer,
  presentAiGatewayLimitUsage
} from './_shared';

export let v1AiGatewayLimitPresenter = Presenter.create(aiGatewayLimitType)
  .presenter(async ({ limit, consumer }) => ({
    object: 'ai_gateway.limit' as const,

    id: limit.id,
    name: limit.name,
    scope: limit.scope,
    token: limit.token ? { id: limit.token.id, name: limit.token.name } : null,
    consumer: presentAiGatewayConsumer(consumer),

    metric: limit.metric,
    amount: limit.amount,
    interval: limit.interval,
    mode: limit.mode,

    ...presentAiGatewayLimitUsage(limit.usage),
    alert_count: limit.alertCount,

    created_at: limit.createdAt,
    updated_at: limit.updatedAt
  }))
  .schema(
    v.object({
      object: v.literal('ai_gateway.limit', {
        description: 'String representing the object’s type.'
      }),

      id: v.string({ description: 'Unique ID.', examples: ['aglm_0mabc123'] }),
      name: v.nullable(
        v.string({ description: 'Display name. `null` when the limit has none.' })
      ),
      scope: aiGatewayLimitScopeSchema,
      token: aiGatewayLimitTokenSchema(
        'Token the limit counts. `null` unless `scope` is `token`.'
      ),
      consumer: aiGatewayConsumerSchema(
        'Consumer the limit counts. `null` unless `scope` is `consumer`, or when the consumer no longer exists.'
      ),

      metric: aiGatewayLimitMetricSchema,
      amount: v.number({ description: 'The most that can be used per interval.' }),
      interval: aiGatewayLimitIntervalSchema,
      mode: aiGatewayLimitModeSchema,

      ...aiGatewayLimitUsageFields,
      alert_count: v.number({ description: 'Number of alerts that watch this limit.' }),

      created_at: v.date({ description: 'Creation time.' }),
      updated_at: v.date({ description: 'Last update time.' })
    })
  )
  .build();
