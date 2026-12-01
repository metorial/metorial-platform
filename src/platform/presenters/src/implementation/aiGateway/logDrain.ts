import { v } from '@lowerdeck/validation';
import type { AiGatewayLogDrain } from '@metorial/module-ai-gateway';
import { Presenter } from '@metorial/presenter';
import { aiGatewayLogDrainType } from '../../types';

type LogDrainFilter = AiGatewayLogDrain['filter'];

let presentFilter = (filter: LogDrainFilter) => ({
  token_ids: filter.tokenIds ?? null,
  consumer_ids: filter.consumerRefs ?? null,
  models: filter.modelSlugs ?? null,
  virtual_model_ids: filter.virtualModelIds ?? null,
  rule_ids: filter.ruleIds ?? null,
  providers: filter.providerSlugs ?? null,
  provider_connection_ids: filter.connectionIds ?? null,
  connection_owner: filter.connectionOwner ?? null,
  statuses: filter.statuses ?? null,
  sources: filter.sources ?? null,
  cache_hit: filter.cacheHit ?? null,
  guardrail: filter.guardrail
    ? { check: filter.guardrail.check ?? null, action: filter.guardrail.action ?? null }
    : null
});

let idList = (description: string) => v.nullable(v.array(v.string(), { description }));

export let aiGatewayLogDrainFilterSchema = v.object(
  {
    token_ids: idList('Only requests made with these AI gateway tokens'),
    consumer_ids: idList('Only requests made with tokens of these consumers'),
    models: idList('Only requests for these models, by slug'),
    virtual_model_ids: idList('Only requests routed by these virtual models'),
    rule_ids: idList('Only requests routed by these virtual model rules'),
    providers: idList('Only requests served by these providers, by slug'),
    provider_connection_ids: idList('Only requests served through these provider connections'),
    connection_owner: v.nullable(
      v.enumOf(['customer', 'platform'], {
        description:
          'Only requests served through your own provider connections (customer) or through Metorial (platform)'
      })
    ),
    statuses: v.nullable(
      v.array(v.enumOf(['succeeded', 'failed', 'cancelled', 'rejected']), {
        description: 'Only requests that ended with these statuses'
      })
    ),
    sources: v.nullable(
      v.array(v.enumOf(['api', 'playground']), {
        description: 'Only requests from these sources'
      })
    ),
    cache_hit: v.nullable(
      v.boolean({ description: 'Only requests that were, or were not, served from the cache' })
    ),
    guardrail: v.nullable(
      v.object(
        {
          check: v.nullable(v.string({ description: 'The guardrail check that ran' })),
          action: v.nullable(
            v.enumOf(['block', 'redact', 'flag'], {
              description: 'What the guardrail did'
            })
          )
        },
        { description: 'Only requests where a guardrail took action' }
      )
    )
  },
  {
    description:
      'Which requests the drain receives. Null fields do not narrow the selection; every request is sent when all are null.'
  }
);

export let v1AiGatewayLogDrainPresenter = Presenter.create(aiGatewayLogDrainType)
  .presenter(async ({ logDrain, signingSecret }) => ({
    object: 'ai_gateway.log_drain' as const,

    id: logDrain.id,
    name: logDrain.name,
    provider: logDrain.provider,

    config: logDrain.config as Record<string, unknown>,
    secret_hint: logDrain.secretHint,
    ...(signingSecret ? { signing_secret: signingSecret } : {}),

    filter: presentFilter(logDrain.filter),
    include_content: logDrain.includeContent,

    status: logDrain.status,
    status_message: logDrain.statusMessage,
    last_delivered_at: logDrain.lastDeliveredAt,
    lag_seconds: logDrain.lagSeconds,

    created_at: logDrain.createdAt,
    updated_at: logDrain.changedAt
  }))
  .schema(
    v.object({
      object: v.literal('ai_gateway.log_drain', {
        description: "String representing the object's type"
      }),

      id: v.string({ description: "The log drain's unique identifier" }),
      name: v.string({ description: "The log drain's name" }),
      provider: v.enumOf(['webhook', 'otlp', 'datadog', 'splunk', 's3'], {
        description: 'Where the drain sends inference logs'
      }),

      config: v.record(v.any(), {
        description:
          'Provider-specific settings that are not secret. webhook: url. otlp: endpoint, protocol and headerNames, the names of the headers sent with every request. datadog: site, service and tags. splunk: url, index and source. s3: bucket, region, prefix and endpoint.'
      }),
      secret_hint: v.nullable(
        v.string({
          description:
            'The last characters of the secret, or the role for S3 drains that assume one, to recognize it by. The secret itself is never returned.'
        })
      ),
      signing_secret: v.optional(
        v.string({
          description:
            'The secret webhook drains sign their requests with. Only returned when the drain is created and when the secret is rotated.'
        })
      ),

      filter: aiGatewayLogDrainFilterSchema,
      include_content: v.boolean({
        description:
          'Whether the drain receives prompts and completions. Without it, logs only carry metadata, usage and cost.'
      }),

      status: v.enumOf(['active', 'paused_by_user', 'paused_by_error'], {
        description:
          'Whether logs are delivered. active: logs are delivered. paused_by_user: you paused the drain. paused_by_error: delivery kept failing, see status_message; resume the drain once the destination works again.'
      }),
      status_message: v.nullable(
        v.string({
          description: 'Why delivery was paused, e.g. the error the destination returned'
        })
      ),
      last_delivered_at: v.nullable(
        v.date({ description: 'When logs were last delivered to the destination' })
      ),
      lag_seconds: v.nullable(
        v.number({
          description:
            'How far delivery is behind, in seconds. Null until the drain has delivered logs.'
        })
      ),

      created_at: v.date(),
      updated_at: v.date()
    })
  )
  .build();
