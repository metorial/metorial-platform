import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import { aiGatewayInferenceLogType } from '../../types';
import {
  aiGatewayConsumerSchema,
  aiGatewayTokenPreviewSchema,
  presentAiGatewayConsumer,
  presentAiGatewayTokenPreview
} from './_shared';
import { aiGatewayGuardrailMatchesSchema } from './guardrail';

let connectionFields = {
  provider: v.string({
    description:
      'The provider that served the request, by slug. metorial for the Metorial provider.'
  }),
  connection_owner: v.enumOf(['customer', 'platform'], {
    description:
      "customer for one of your provider connections, platform for Metorial's own provider accounts"
  }),
  connection_id: v.nullable(
    v.string({ description: 'Your provider connection. Null for the Metorial provider.' })
  ),
  vendor_model_id: v.nullable(
    v.string({
      description: "The provider's own model id. Null for the Metorial provider."
    })
  )
};

let errorSchema = v.object(
  {
    code: v.string({ description: 'A machine-readable error code' }),
    message: v.string({ description: 'A human-readable description of the error' }),
    stage: v.nullable(
      v.enumOf(['request', 'limits', 'routing', 'upstream', 'internal'], {
        description:
          'Where the request stopped: request (invalid or unsupported parameters), limits, routing, upstream (refused or broken off by the provider) or internal'
      })
    ),
    param: v.nullable(
      v.string({ description: 'The request parameter that caused the error' })
    ),
    http_status: v.nullable(
      v.number({ description: 'The HTTP status returned for the error' })
    ),
    provider_code: v.nullable(v.string({ description: "The provider's own error code" }))
  },
  { description: 'Why the request did not succeed' }
);

let ms = (description: string) =>
  v.nullable(v.number({ description: `${description}, in ms` }));

let usageSchema = (description: string) =>
  v.object(
    {
      input: v.object(
        {
          total: v.number({ description: 'All input tokens.' }),
          no_cache: v.number({ description: 'Input tokens not read from the cache.' }),
          cache_read: v.number({ description: 'Input tokens read from the prompt cache.' }),
          cache_write: v.object(
            {
              total: v.number({
                description: 'All input tokens written to the prompt cache.'
              }),
              by_ttl: v.array(
                v.object({
                  ttl: v.nullable(
                    v.string({
                      description:
                        "How long the provider keeps the cached tokens, for example `5m` or `1h`. `null` when the provider didn't say; those tokens are priced at the provider's default lifetime."
                    })
                  ),
                  tokens: v.number({ description: 'Tokens written with this lifetime.' })
                }),
                { description: 'Cache writes split by cache lifetime. Sums to `total`.' }
              )
            },
            { description: 'Input tokens written to the prompt cache.' }
          )
        },
        { description: 'Input token counts.' }
      ),
      output: v.object(
        {
          total: v.number({ description: 'All output tokens.' }),
          text: v.number({ description: 'Output tokens of generated text.' }),
          reasoning: v.number({ description: 'Output tokens used for reasoning.' })
        },
        { description: 'Output token counts.' }
      )
    },
    { description }
  );

let costComponent = (description: string) =>
  v.number({ description: `USD for ${description}` });

let presentConnection = (connection: {
  provider: string;
  connection_owner: 'customer' | 'platform';
  connection_id: string | null;
  vendor_model_id: string | null;
}) => ({
  provider: connection.provider,
  connection_owner: connection.connection_owner,
  connection_id: connection.connection_id,
  vendor_model_id: connection.vendor_model_id
});

export let v1AiGatewayInferenceLogPresenter = Presenter.create(aiGatewayInferenceLogType)
  .presenter(async ({ log, consumer, gatewayToken }) => {
    let {
      object: _object,
      organizationId: _organizationId,
      projectId: _projectId,
      instanceId: _instanceId,
      consumerRef: _consumerRef,
      consumer_id: _consumerId,
      ...rest
    } = log;

    return {
      ...rest,
      object: 'ai_gateway.inference_log' as const,
      token: presentAiGatewayTokenPreview(gatewayToken),
      consumer: presentAiGatewayConsumer(consumer),
      route: rest.route ? presentConnection(rest.route) : null,
      attempts: rest.attempts.map(attempt => ({ ...attempt, ...presentConnection(attempt) }))
    };
  })
  .schema(
    v.object({
      object: v.literal('ai_gateway.inference_log', {
        description: "String representing the object's type"
      }),

      id: v.string({ description: "The inference log's unique identifier" }),
      token_id: v.string({ description: 'The AI gateway token the request was made with' }),
      token: aiGatewayTokenPreviewSchema(
        'AI gateway token the request was made with. `null` once the token no longer exists, for example a playground token after it expired.'
      ),
      consumer: aiGatewayConsumerSchema(
        'The consumer of the token at the time of the request. Null if the token had no consumer or the consumer no longer exists.'
      ),
      source: v.enumOf(['api', 'playground'], {
        description:
          'Where the request came from: `api` for requests made with an AI gateway token, `playground` for requests sent from the dashboard playground'
      }),
      actor_id: v.nullable(
        v.string({
          description:
            'The dashboard member who sent a playground request. Null for API requests.'
        })
      ),

      dialect: v.enumOf(['openai_chat', 'anthropic_messages', 'open_responses'], {
        description: 'The API format the request was made in'
      }),
      operation: v.enumOf(['generate', 'stream', 'embed', 'count_tokens'], {
        description: 'What the request did'
      }),
      request_id: v.nullable(
        v.string({ description: 'The request id sent by the client, if any' })
      ),

      requested_model: v.string({
        description: 'The model or virtual model as given in the request'
      }),
      model: v.nullable(
        v.object(
          {
            id: v.nullable(v.string({ description: "The model's unique identifier" })),
            slug: v.string({ description: "The model's slug" }),
            lab_slug: v.string({ description: 'The lab that makes the model' })
          },
          { description: 'The model that was used. Null if no model was resolved.' }
        )
      ),
      virtual_model: v.nullable(
        v.object(
          {
            id: v.string({ description: "The virtual model's unique identifier" }),
            slug: v.string({ description: "The virtual model's slug" }),
            version_id: v.string({ description: 'The virtual model version that was used' }),
            version_number: v.number({ description: 'The number of that version' }),
            rule_id: v.nullable(
              v.string({ description: 'The rule that matched. Null when no rule matched.' })
            ),
            reason: v.enumOf(['rule', 'default', 'sticky'], {
              description:
                "Why the targets were chosen: a rule matched, the version's defaults applied, or an earlier choice was reused"
            }),
            trace: v.array(
              v.object({
                rule_id: v.string({ description: 'The rule that was evaluated' }),
                outcome: v.string({ description: 'What evaluating the rule resulted in' }),
                error: v.nullable(v.string({ description: 'Why evaluating the rule failed' }))
              }),
              { description: 'Every rule that was evaluated, in order' }
            ),
            targets: v.array(v.string(), {
              description: 'The models the request could be routed to'
            }),
            skipped_targets: v.array(
              v.object({
                model: v.string({ description: 'The model that was skipped' }),
                reason: v.string({ description: 'Why it was skipped' })
              }),
              { description: 'Targets that could not be used' }
            ),
            decision: v.nullable(
              v.object(
                {
                  model: v.string({ description: 'The model that made the decision' }),
                  source: v.nullable(
                    v.enumOf(['customer', 'platform'], {
                      description:
                        'customer if the decision ran over your provider connection, platform for the Metorial provider'
                    })
                  ),
                  cached: v.boolean({ description: 'Whether a cached decision was reused' }),
                  forced: v.array(v.string(), {
                    description:
                      'Signals whose values were forced when testing the virtual model instead of coming from the decision model'
                  }),
                  latency_ms: v.number({ description: 'How long the decision took, in ms' }),
                  input_tokens: v.number({ description: 'Input tokens the decision used' }),
                  cost_usd: v.number({ description: 'What the decision cost, in USD' }),
                  signals: v.nullable(
                    v.record(v.any(), { description: 'The signals the decision produced' })
                  ),
                  error: v.nullable(
                    v.object(
                      {
                        code: v.string({ description: 'A machine-readable error code' }),
                        message: v.string({ description: 'A human-readable description' })
                      },
                      { description: 'Why the decision failed' }
                    )
                  )
                },
                { description: 'The model-made routing decision, when a rule asked for one' }
              )
            )
          },
          {
            description: 'How the virtual model routed the request. Null for direct requests.'
          }
        )
      ),
      metadata: v.record(v.string(), { description: 'Metadata sent with the request' }),
      route: v.nullable(
        v.object(connectionFields, {
          description: 'Where the request was served. Null if it never reached a provider.'
        })
      ),
      attempts: v.array(
        v.object({
          ...connectionFields,
          started_at: v.date({ description: 'When the attempt started' }),
          duration_ms: v.number({ description: 'How long the attempt took, in ms' }),
          outcome: v.enumOf(['succeeded', 'failed', 'cancelled'], {
            description: 'How the attempt ended'
          }),
          error: v.nullable(errorSchema)
        }),
        {
          description:
            'Every provider the request was sent to, in order. More than one when fallbacks were used.'
        }
      ),

      status: v.enumOf(['succeeded', 'failed', 'cancelled', 'rejected'], {
        description:
          'How the request ended. rejected requests never reached a provider (invalid parameters, limits or routing); failed ones were refused or broken off by the provider.'
      }),
      finish_reason: v.nullable(
        v.string({ description: 'Why the model stopped generating, as reported by it' })
      ),
      error: v.nullable(errorSchema),

      usage: v.nullable(
        usageSchema(
          'Tokens the provider processed. Null if the request never reached a provider. All zero for response cache hits.'
        )
      ),
      cost: v.object(
        {
          total_usd: v.number({
            description:
              'What the request cost in total, in USD, including the routing decision'
          }),
          customer_usd: v.number({
            description: 'The part billed on your own provider connections, in USD'
          }),
          metorial_usd: v.number({
            description:
              'The part Metorial bills: requests served by the Metorial provider and decisions that ran on it, in USD'
          }),
          decision_usd: v.number({
            description:
              "The virtual model's routing decision, in USD, whichever side paid for it"
          })
        },
        { description: 'What the request cost, split by who bills it. Zero for cache hits.' }
      ),
      billed_cost: v.nullable(
        v.object(
          {
            currency: v.literal('USD', { description: 'The currency of every amount' }),
            priced: v.boolean({
              description:
                'Whether every part of the request could be priced. Parts without a known price count as 0.'
            }),
            unpriced_components: v.array(
              v.enumOf(['input', 'cache_read', 'cache_write', 'output', 'reasoning']),
              {
                description:
                  'Token types that had tokens but no known price, so they count as 0. Empty when `priced` is `true`.'
              }
            ),
            total_usd: v.number({ description: 'What the request cost, in USD' }),
            components: v.object(
              {
                input: costComponent('input tokens'),
                cache_read: costComponent('tokens read from the prompt cache'),
                cache_write: costComponent('tokens written to the prompt cache'),
                output: costComponent('output tokens'),
                reasoning: costComponent('reasoning tokens')
              },
              { description: 'The cost broken down by token type' }
            ),
            pricing_source: v.enumOf(['offering', 'connection', 'routing_rule'], {
              description:
                "Where the prices came from: the provider's list price, your connection's pricing override, or the Metorial provider's price"
            })
          },
          {
            description:
              'How the cost of the model call was priced, without the routing decision. Null if no cost was recorded, e.g. when it never reached a provider.'
          }
        )
      ),
      cache: v.nullable(
        v.object(
          {
            hit: v.boolean({
              description: 'Whether the response was served from the response cache'
            }),
            source_log_id: v.string({
              description: 'The inference log of the request whose response was stored'
            }),
            age_ms: v.number({
              description:
                'How old the stored response was when it was served, in milliseconds'
            }),
            saved_usd: v.number({
              description:
                'What the request would have cost without the cache: what the source request cost, in USD'
            }),
            served_usage: usageSchema(
              'Tokens of the stored response, as the source request used them. No provider processed them for this request.'
            )
          },
          {
            description:
              'Set when the response came from the response cache. No provider was called, so `usage` is all zero and the request costs nothing. Null otherwise.'
          }
        )
      ),
      guardrails: v.nullable(
        v.object(
          {
            blocked: v.boolean({
              description:
                'Whether a guardrail rejected the request. Content is never stored for blocked requests.'
            }),
            matches: aiGatewayGuardrailMatchesSchema,
            truncated: v.boolean({
              description: 'Whether the text was too long to scan completely.'
            })
          },
          {
            description:
              'What the guardrails found. Matched values are never stored. `null` when no guardrails applied to the request.'
          }
        )
      ),

      rulesets: v.array(
        v.object({
          id: v.string({ description: 'Unique ID of the ruleset.' }),
          kind: v.enumOf(['global', 'shared', 'custom'], {
            description:
              'Whether the ruleset is the global one, a shared one, or custom to a token or consumer.'
          }),
          name: v.nullable(
            v.string({
              description: 'Display name. `null` for the global and custom rulesets.'
            })
          ),
          tier: v.enumOf(['token', 'consumer', 'group', 'global'], {
            description: 'Which part of the chain the ruleset applied through.'
          })
        }),
        {
          description:
            'The rulesets that applied to the request, strongest first. Empty for requests logged before rulesets existed.'
        }
      ),

      timing: v.object(
        {
          received_at: v.date({ description: 'When the gateway received the request' }),
          upstream_started_at: v.nullable(
            v.date({ description: 'When the request was sent to the provider' })
          ),
          first_token_at: v.nullable(
            v.date({ description: 'When the first token was received' })
          ),
          completed_at: v.date({ description: 'When the request completed' }),
          total_ms: v.number({ description: 'How long the whole request took, in ms' }),
          upstream_ms: ms('How long the provider took'),
          time_to_first_token_ms: ms('How long until the first token arrived')
        },
        { description: 'When the request ran and how long it took' }
      ),
      request: v.object(
        {
          message_count: v.nullable(v.number({ description: 'Messages in the request' })),
          tool_count: v.nullable(v.number({ description: 'Tools offered in the request' })),
          max_output_tokens: v.nullable(
            v.number({ description: 'The output token limit set in the request' })
          ),
          user_agent: v.nullable(v.string({ description: "The client's user agent" }))
        },
        { description: 'A summary of the request, without its content' }
      ),

      has_content: v.boolean({
        description:
          'Whether the request and response bodies were stored. They are only stored while content logging is enabled.'
      }),
      content: v.nullable(
        v.object(
          {
            request: v.record(v.any(), {
              description: 'The request body as sent by the client'
            }),
            response: v.nullable(
              v.record(v.any(), { description: 'The response body. Null if there was none.' })
            )
          },
          {
            description:
              'The request and response bodies. Only returned when requested with include_content and still stored.'
          }
        )
      ),

      replay_body: v.nullable(
        v.record(v.any(), {
          description:
            'The request body in its dialect with model set to the requested model, ready to send again. Only returned with content, and null for token counting requests.'
        })
      ),

      expires_at: v.date({ description: 'When the log is deleted' }),
      created_at: v.date({ description: 'When the gateway received the request' })
    })
  )
  .build();
