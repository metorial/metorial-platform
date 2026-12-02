import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import { aiGatewayLimitAlertType } from '../../types';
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
import { aiGatewayMemberPreviewSchema, presentAiGatewayMemberPreview } from './alertRecipient';

export let v1AiGatewayLimitAlertPresenter = Presenter.create(aiGatewayLimitAlertType)
  .presenter(async ({ limitAlert, consumer, members, status }) => {
    let limit = limitAlert.limit;

    return {
      object: 'ai_gateway.limit_alert' as const,

      id: limitAlert.id,
      name: limitAlert.name,
      scope: limitAlert.scope,
      token: limit.token ? { id: limit.token.id, name: limit.token.name } : null,
      consumer: presentAiGatewayConsumer(consumer),

      limit: {
        id: limit.id,
        name: limit.name,
        metric: limit.metric,
        amount: limit.amount,
        interval: limit.interval,
        mode: limit.mode,
        ...presentAiGatewayLimitUsage(limit.usage)
      },

      thresholds: limitAlert.thresholds,
      enabled: limitAlert.enabled,
      status,
      recipients: members.map(presentAiGatewayMemberPreview),
      recipient_count: limitAlert.recipientCount,

      last_trigger: limitAlert.lastTrigger
        ? {
            threshold: limitAlert.lastTrigger.threshold,
            used: limitAlert.lastTrigger.used,
            created_at: limitAlert.lastTrigger.createdAt,
            delivered_at: limitAlert.lastTrigger.deliveredAt
          }
        : null,

      created_at: limitAlert.createdAt,
      updated_at: limitAlert.updatedAt
    };
  })
  .schema(
    v.object({
      object: v.literal('ai_gateway.limit_alert', {
        description: 'String representing the object’s type.'
      }),

      id: v.string({ description: 'Unique ID.', examples: ['agla_0mabc123'] }),
      name: v.nullable(
        v.string({ description: 'Display name. `null` when the alert has none.' })
      ),
      scope: aiGatewayLimitScopeSchema,
      token: aiGatewayLimitTokenSchema(
        'Token whose limit the alert watches. `null` unless `scope` is `token`.'
      ),
      consumer: aiGatewayConsumerSchema(
        'Consumer whose limit the alert watches. `null` unless `scope` is `consumer`, or when the consumer no longer exists.'
      ),

      limit: v.object(
        {
          id: v.string({ description: 'Unique ID.', examples: ['aglm_0mabc123'] }),
          name: v.nullable(
            v.string({ description: 'Display name. `null` when the limit has none.' })
          ),
          metric: aiGatewayLimitMetricSchema,
          amount: v.number({ description: 'The most that can be used per interval.' }),
          interval: aiGatewayLimitIntervalSchema,
          mode: aiGatewayLimitModeSchema,
          ...aiGatewayLimitUsageFields
        },
        { description: 'Limit the alert watches, with its current usage.' }
      ),

      thresholds: v.array(v.number(), {
        description:
          'Percentages of the limit that send a notification. Each one fires at most once per limit window.'
      }),
      enabled: v.boolean({
        description:
          'Whether the alert is evaluated. Disabled alerts never send notifications.'
      }),
      status: v.enumOf(['active', 'disabled', 'no_recipients'], {
        description:
          '`active` when the alert is enabled and someone receives it. `disabled` when `enabled` is `false`. `no_recipients` when it is enabled but neither the alert nor the instance has a recipient, so triggers are recorded without being sent.'
      }),
      recipients: v.array(aiGatewayMemberPreviewSchema(), {
        description:
          'Members who receive this alert specifically, up to 50. Members subscribed to every alert of the instance are listed by the alert recipients endpoint with `all_alerts`.'
      }),
      recipient_count: v.number({
        description:
          'Number of members who receive this alert specifically. Can be higher than the length of `recipients`.'
      }),

      last_trigger: v.nullable(
        v.object(
          {
            threshold: v.number({ description: 'Percentage of the limit that was crossed.' }),
            used: v.number({ description: 'Usage when the threshold was crossed.' }),
            created_at: v.date({ description: 'Creation time.' }),
            delivered_at: v.nullable(
              v.date({
                description:
                  'When the notification was sent. `null` while delivery is pending.'
              })
            )
          },
          {
            description:
              'Latest notification this alert sent. `null` when it has not sent any.'
          }
        )
      ),

      created_at: v.date({ description: 'Creation time.' }),
      updated_at: v.date({ description: 'Last update time.' })
    })
  )
  .build();
