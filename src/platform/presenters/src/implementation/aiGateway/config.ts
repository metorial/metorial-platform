import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import { aiGatewayConfigType } from '../../types';
import { aiGatewayLimitUsageFields, presentAiGatewayLimitUsage } from './_shared';

let restrictionSchema = (description: string) =>
  v.nullable(
    v.object(
      {
        reason: v.nullable(v.string({ description: 'Why the restriction applies' })),
        since: v.date({ description: 'When the restriction started' })
      },
      { description }
    )
  );

export let v1AiGatewayConfigPresenter = Presenter.create(aiGatewayConfigType)
  .presenter(async ({ config: { instance, project, limitUsage, inferenceUrl } }) => ({
    object: 'ai_gateway.config' as const,

    log_retention_days: instance.logRetentionDays,
    settings: {
      content_logging: { retention_days: instance.settings.contentLogging.retentionDays },
      metorial_models: { enabled: instance.settings.metorialModelsEnabled },
      fallbacks: { enabled: instance.settings.fallbacksEnabled }
    },

    plan_limits: project.platformLimits.map((limit, index) => ({
      metric: limit.metric,
      amount: limit.amount,
      interval_seconds: limit.intervalSeconds,
      ...presentAiGatewayLimitUsage(limitUsage.project[index])
    })),
    disabled: project.disabled
      ? { reason: project.disabled.reason, since: project.disabled.since }
      : null,
    billing_restriction: project.billingRestriction
      ? { reason: project.billingRestriction.reason, since: project.billingRestriction.since }
      : null,
    inference_url: inferenceUrl,

    updated_at: instance.updatedAt
  }))
  .schema(
    v.object({
      object: v.literal('ai_gateway.config', {
        description: "String representing the object's type"
      }),

      log_retention_days: v.number({
        description:
          'How many days inference logs (metadata, usage and cost, without content) are kept. Usage timelines are built from these logs, so they reach back no further.'
      }),
      settings: v.object(
        {
          content_logging: v.object(
            {
              retention_days: v.number({
                description:
                  'How many days stored request and response bodies are kept. Whether bodies are stored at all is set by rulesets.'
              })
            },
            { description: 'Storing prompts and responses.' }
          ),
          metorial_models: v.object(
            {
              enabled: v.boolean({
                description:
                  'Whether requests can use models billed via Metorial. Your own provider connections are always tried first.'
              })
            },
            { description: 'Models billed via Metorial.' }
          ),
          fallbacks: v.object(
            {
              enabled: v.boolean({
                description:
                  'Whether a failed request is retried with the next provider that serves the model. When disabled, only the first candidate is tried.'
              })
            },
            { description: 'Provider fallbacks' }
          )
        },
        { description: 'Settings for every request made through the AI gateway' }
      ),

      plan_limits: v.array(
        v.object({
          metric: v.enumOf(['requests', 'tokens', 'metorial_spend_usd'], {
            description:
              'What the limit counts. metorial_spend_usd only counts what Metorial bills, not traffic over your own provider connections.'
          }),
          amount: v.number({ description: 'The most that can be used per interval' }),
          interval_seconds: v.number({ description: 'The window the amount applies to' }),
          ...aiGatewayLimitUsageFields
        }),
        {
          description:
            "Limits from your Metorial plan. They apply to all of the project's instances combined."
        }
      ),
      disabled: restrictionSchema(
        'Set when the AI gateway is disabled for the project, e.g. because it is not on your plan. Every request is rejected.'
      ),
      billing_restriction: restrictionSchema(
        'Set when the Metorial provider is unavailable because of billing, e.g. when you are out of credits. Requests over your own provider connections still work.'
      ),
      inference_url: v.nullable(
        v.string({
          description:
            'The base URL to send inference requests to with an AI gateway token, e.g. for OpenAI and Anthropic SDKs. Null when this installation does not expose the gateway publicly.'
        })
      ),

      updated_at: v.date({ description: 'When the configuration was last changed' })
    })
  )
  .build();
