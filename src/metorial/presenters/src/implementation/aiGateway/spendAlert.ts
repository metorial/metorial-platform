import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import { aiGatewaySpendAlertType } from '../../types';
import {
  aiGatewayConsumerSchema,
  aiGatewayLimitUsageFields,
  presentAiGatewayConsumer,
  presentAiGatewayLimitUsage
} from './_shared';

export let v1AiGatewaySpendAlertPresenter = Presenter.create(aiGatewaySpendAlertType)
  .presenter(async ({ spendAlert, consumer, members }) => ({
    object: 'ai_gateway.spend_alert' as const,

    id: spendAlert.id,
    scope: spendAlert.scope,
    token: spendAlert.token ? { id: spendAlert.token.id, name: spendAlert.token.name } : null,
    consumer: presentAiGatewayConsumer(consumer),

    limit: {
      id: spendAlert.limitId,
      amount: spendAlert.limit?.amount ?? null,
      interval: spendAlert.limit?.interval ?? null,
      mode: spendAlert.limit?.mode ?? null,
      ...presentAiGatewayLimitUsage(spendAlert.limit)
    },

    thresholds: spendAlert.thresholds,
    notify_admins: spendAlert.notifyAdmins,
    members: members.map(member => ({
      object: 'organization.member#preview' as const,
      id: member.id,
      name: member.name,
      email: member.email,
      role: member.role
    })),
    enabled: spendAlert.enabled,

    last_trigger: spendAlert.lastTrigger
      ? {
          threshold: spendAlert.lastTrigger.threshold,
          used_usd: spendAlert.lastTrigger.usedUsd,
          created_at: spendAlert.lastTrigger.createdAt,
          delivered_at: spendAlert.lastTrigger.deliveredAt
        }
      : null,

    created_at: spendAlert.createdAt,
    updated_at: spendAlert.updatedAt
  }))
  .schema(
    v.object({
      object: v.literal('ai_gateway.spend_alert', {
        description: "String representing the object's type"
      }),

      id: v.string({ description: "The spend alert's unique identifier" }),
      scope: v.enumOf(['instance', 'token', 'consumer'], {
        description:
          'Whose spend limit the alert watches: the instance, one token or one consumer'
      }),
      token: v.nullable(
        v.object(
          {
            id: v.string({ description: "The token's unique identifier" }),
            name: v.string({ description: "The token's name" })
          },
          { description: 'The token whose limit the alert watches. Null for other scopes.' }
        )
      ),
      consumer: aiGatewayConsumerSchema(
        'The consumer whose limit the alert watches. Null for other scopes or if the consumer no longer exists.'
      ),

      limit: v.object(
        {
          id: v.string({ description: 'The id of the spend limit the alert watches' }),
          amount: v.nullable(
            v.number({
              description: 'The limit in USD per window. Null if it cannot be read.'
            })
          ),
          interval: v.nullable(
            v.enumOf(['1m', '1h', '1d', '1mo'], {
              description: 'The window the limit applies to'
            })
          ),
          mode: v.nullable(
            v.enumOf(['enforce', 'monitor'], {
              description:
                'Whether the limit rejects requests once reached (`enforce`) or only counts spend (`monitor`)'
            })
          ),
          ...aiGatewayLimitUsageFields
        },
        { description: 'The spend limit the thresholds are percentages of' }
      ),

      thresholds: v.array(v.number(), {
        description:
          'Percentages of the limit that send a notification, each at most once per window'
      }),
      notify_admins: v.boolean({
        description: 'Whether every admin of the organization is notified when the alert fires'
      }),
      members: v.array(
        v.object({
          object: v.literal('organization.member#preview', {
            description: "String representing the object's type"
          }),
          id: v.string({ description: "The member's unique identifier" }),
          name: v.string({ description: "The member's name" }),
          email: v.string({ description: "The member's email address" }),
          role: v.enumOf(['admin', 'member'], { description: "The member's role" })
        }),
        {
          description:
            'Organization members notified in addition to the admins. Members who left the organization are not listed.'
        }
      ),
      enabled: v.boolean({ description: 'Whether the alert is evaluated' }),

      last_trigger: v.nullable(
        v.object(
          {
            threshold: v.number({ description: 'The threshold that was crossed' }),
            used_usd: v.number({ description: 'The spend when the threshold was crossed' }),
            created_at: v.date({ description: 'When the threshold was crossed' }),
            delivered_at: v.nullable(
              v.date({ description: 'When the notification was sent. Null while pending.' })
            )
          },
          { description: 'The last notification the alert sent. Null if it never fired.' }
        )
      ),

      created_at: v.date(),
      updated_at: v.date()
    })
  )
  .build();
