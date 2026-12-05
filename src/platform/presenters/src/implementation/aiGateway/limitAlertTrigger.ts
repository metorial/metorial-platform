import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import { aiGatewayLimitAlertTriggerType } from '../../types';
import { aiGatewayLimitMetricSchema } from './_shared';

export let v1AiGatewayLimitAlertTriggerPresenter = Presenter.create(
  aiGatewayLimitAlertTriggerType
)
  .presenter(async ({ trigger }) => ({
    object: 'ai_gateway.limit_alert_trigger' as const,

    id: trigger.id,
    limit_alert_id: trigger.alertId,

    metric: trigger.metric,
    threshold: trigger.threshold,
    used: trigger.used,
    amount: trigger.amount,
    enforced: trigger.enforced,
    window_start: trigger.windowStart,
    window_end: trigger.windowEnd,

    notified: trigger.notified,
    delivered_at: trigger.deliveredAt,
    delivery_error: trigger.deliveryError,
    recipient_count: trigger.recipientCount,

    created_at: trigger.createdAt
  }))
  .schema(
    v.object({
      object: v.literal('ai_gateway.limit_alert_trigger', {
        description: 'String representing the object’s type.'
      }),

      id: v.string({ description: 'Unique ID.', examples: ['aglt_0mabc123'] }),
      limit_alert_id: v.nullable(
        v.string({
          description: 'Alert that was triggered. `null` when the alert has been deleted.',
          examples: ['agla_0mabc123']
        })
      ),

      metric: aiGatewayLimitMetricSchema,
      threshold: v.number({ description: 'Percentage of the limit that was crossed.' }),
      used: v.number({ description: 'Usage when the threshold was crossed.' }),
      amount: v.number({ description: 'The limit amount when the threshold was crossed.' }),
      enforced: v.boolean({
        description: '`true` when the limit rejects requests, `false` when it only monitors.'
      }),
      window_start: v.date({ description: 'Start of the limit window that was crossed.' }),
      window_end: v.date({ description: 'End of the limit window that was crossed.' }),

      notified: v.boolean({
        description:
          '`false` when a higher threshold crossed in the same evaluation was sent instead, so this one sent no notification.'
      }),
      delivered_at: v.nullable(
        v.date({ description: 'When delivery finished. `null` while delivery is pending.' })
      ),
      delivery_error: v.nullable(
        v.string({
          description:
            'Why no notification was sent. `no_recipients` when nobody was subscribed. `null` when delivery succeeded or is pending.'
        })
      ),
      recipient_count: v.nullable(
        v.number({
          description:
            'Number of members the notification went to. `null` while delivery is pending.'
        })
      ),

      created_at: v.date({ description: 'Creation time.' })
    })
  )
  .build();
