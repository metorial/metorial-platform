import { v } from '@lowerdeck/validation';
import { aiGatewayConfigService } from '@metorial/module-ai-gateway';
import { aiGatewayConfigPresenter } from '@metorial/presenters';
import { Controller } from '@metorial/rest';
import { checkAccess } from '../../../middleware/checkAccess';
import { instancePath } from '../../../middleware/instanceGroup';
import {
  aiGatewayInstanceGroup,
  aiGatewayReadScopes,
  aiGatewayWriteScopes
} from './_middleware';
import { guardrailPolicyValidator, limitsValidator, toGuardrailPolicy } from './_validators';

let settingsValidator = v.object(
  {
    content_logging: v.optional(
      v.object({
        enabled: v.optional(
          v.boolean({
            description: 'Store request and response bodies with inference logs'
          })
        ),
        retention_days: v.optional(
          v.number({
            description: 'How many days stored bodies are kept, from 1 to 90. Defaults to 7.',
            modifiers: [v.integer(), v.minValue(1), v.maxValue(90)]
          })
        )
      }),
      {
        description:
          'Storing prompts and responses. Applies to requests made after the change.'
      }
    ),
    metorial_models: v.optional(
      v.object({
        enabled: v.optional(
          v.boolean({
            description:
              'Allow requests to use models billed via Metorial. Your own provider connections are always tried first.'
          })
        )
      }),
      { description: 'Models billed via Metorial.' }
    ),
    fallbacks: v.optional(
      v.object({
        enabled: v.optional(
          v.boolean({
            description:
              'Retry a failed request with the next provider that serves the model. When disabled, only the first candidate is tried.'
          })
        )
      }),
      { description: 'Provider fallbacks' }
    ),
    zero_data_retention: v.optional(
      v.object({
        required: v.optional(
          v.boolean({
            description:
              'Only route requests to providers that do not retain prompts or responses. Models without such a provider become unavailable.'
          })
        )
      }),
      { description: 'Zero data retention' }
    ),
    caching: v.optional(
      v.object({
        enabled: v.optional(
          v.boolean({
            description:
              'Answer repeated identical requests from a stored response instead of calling the model again. Cached answers cost nothing. Cannot be enabled while zero data retention is required.'
          })
        ),
        ttl_seconds: v.optional(
          v.number({
            description:
              'How long a stored response is served, from 60 seconds to 7 days. Defaults to 1 hour. Requests can ask for a shorter time with the `x-metorial-cache-ttl` header.',
            modifiers: [v.integer(), v.minValue(60), v.maxValue(7 * 86_400)]
          })
        ),
        scope: v.optional(
          v.enumOf(['token', 'instance'], {
            description:
              'Who shares stored responses: `token` serves them only to requests made with the same gateway token, `instance` to every token in the instance. Defaults to `token`.'
          })
        )
      }),
      { description: 'Response caching' }
    ),
    prompt_caching: v.optional(
      v.object({
        mode: v.optional(
          v.enumOf(['off', 'auto'], {
            description:
              "`auto` turns on the provider's prompt caching for requests that don't set it themselves: a cache breakpoint for Anthropic, a prompt cache key for OpenAI and Azure. Cache writes cost more than uncached input and reads much less, so it pays off for prompts that repeat. Defaults to `off`. Requests can override it with the `x-metorial-prompt-cache` header."
          })
        ),
        affinity: v.optional(
          v.enumOf(['instance', 'token', 'off'], {
            description:
              'Which requests are sent to the same upstream account so they can reuse its prompt cache. `instance` groups conversations with the same opening across all tokens in the instance, `token` only within one token, and `off` routes every request independently. Defaults to `instance`.'
          })
        )
      }),
      { description: 'Provider prompt caching' }
    ),
    guardrails: v.optional(
      v.nullable(guardrailPolicyValidator, {
        description:
          'Guardrails for every request in the instance, unless the token has its own. Replaces the current guardrails as a whole. Pass `null` to turn them off.'
      })
    )
  },
  { description: 'The settings to change. Fields you omit keep their current value.' }
);

export let aiGatewayConfigController = Controller.create(
  {
    name: 'AI gateway configuration',
    description:
      'Settings, limits and log retention for every request made through the AI gateway in this instance.'
  },
  {
    get: aiGatewayInstanceGroup
      .get(instancePath('ai-gateway/config', 'aiGateway.config.get'), {
        name: 'Get AI gateway configuration',
        description:
          "Retrieves the instance's AI gateway settings and limits, along with the limits and restrictions of your plan."
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .output(aiGatewayConfigPresenter)
      .do(async ctx => {
        let config = await aiGatewayConfigService.get({ instance: ctx.instance });

        return aiGatewayConfigPresenter.present({ config });
      }),

    update: aiGatewayInstanceGroup
      .patch(instancePath('ai-gateway/config', 'aiGateway.config.update'), {
        name: 'Update AI gateway configuration',
        description:
          'Updates the log retention, settings or limits. Fields you omit keep their current value.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          log_retention_days: v.optional(
            v.number({
              description:
                'How many days inference logs are kept, from 1 to 400. Usage timelines reach back no further. Applies to requests made after the change.',
              modifiers: [v.integer(), v.minValue(1), v.maxValue(400)]
            })
          ),
          settings: v.optional(settingsValidator),
          limits: v.optional(limitsValidator)
        })
      )
      .output(aiGatewayConfigPresenter)
      .do(async ctx => {
        let settings = ctx.body.settings;

        let config = await aiGatewayConfigService.update({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          input: {
            logRetentionDays: ctx.body.log_retention_days,
            settings: settings && {
              contentLogging: settings.content_logging && {
                enabled: settings.content_logging.enabled,
                retentionDays: settings.content_logging.retention_days
              },
              metorialModels: settings.metorial_models && {
                enabled: settings.metorial_models.enabled
              },
              fallbacks: settings.fallbacks && { enabled: settings.fallbacks.enabled },
              zeroDataRetention: settings.zero_data_retention && {
                required: settings.zero_data_retention.required
              },
              caching: settings.caching && {
                enabled: settings.caching.enabled,
                ttlSeconds: settings.caching.ttl_seconds,
                scope: settings.caching.scope
              },
              promptCaching: settings.prompt_caching && {
                mode: settings.prompt_caching.mode,
                affinity: settings.prompt_caching.affinity
              },
              guardrails: settings.guardrails && toGuardrailPolicy(settings.guardrails)
            },
            limits: ctx.body.limits
          }
        });

        return aiGatewayConfigPresenter.present({ config });
      })
  }
);
