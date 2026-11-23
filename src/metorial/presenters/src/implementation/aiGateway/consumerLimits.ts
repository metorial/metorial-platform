import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import { aiGatewayConsumerLimitsType } from '../../types';
import {
  aiGatewayConsumerSchema,
  aiGatewayLimitsSchema,
  presentAiGatewayConsumer,
  presentAiGatewayLimit
} from './_shared';

export let v1AiGatewayConsumerLimitsPresenter = Presenter.create(aiGatewayConsumerLimitsType)
  .presenter(async ({ consumerLimits: { consumer, consumerLimits, limitUsage } }) => ({
    object: 'ai_gateway.consumer_limits' as const,

    consumer: presentAiGatewayConsumer(consumer),
    limits: consumerLimits.limits.map(limit => presentAiGatewayLimit(limit, limitUsage)),

    updated_at: consumerLimits.updatedAt
  }))
  .schema(
    v.object({
      object: v.literal('ai_gateway.consumer_limits', {
        description: "String representing the object's type"
      }),

      consumer: aiGatewayConsumerSchema('The consumer the limits apply to'),
      limits: aiGatewayLimitsSchema,

      updated_at: v.nullable(
        v.date({
          description: 'When the limits were last changed. Null if the consumer has none.'
        })
      )
    })
  )
  .build();
