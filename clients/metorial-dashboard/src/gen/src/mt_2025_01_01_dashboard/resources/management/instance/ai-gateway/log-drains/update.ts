import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayLogDrainsUpdateOutput = {
  object: 'ai_gateway.log_drain';
  id: string;
  name: string;
  provider: 'webhook' | 'otlp' | 'datadog' | 'splunk' | 's3';
  config: Record<string, any>;
  secretHint: string | null;
  signingSecret?: string | undefined;
  filter: {
    tokenIds: string[] | null;
    consumerIds: string[] | null;
    models: string[] | null;
    virtualModelIds: string[] | null;
    ruleIds: string[] | null;
    providers: string[] | null;
    providerConnectionIds: string[] | null;
    connectionOwner: 'customer' | 'platform' | null;
    statuses: ('succeeded' | 'failed' | 'cancelled' | 'rejected')[] | null;
    sources: ('api' | 'playground')[] | null;
    cacheHit: boolean | null;
    guardrail: {
      check: string | null;
      action: 'block' | 'redact' | 'flag' | null;
    } | null;
  };
  includeContent: boolean;
  status: 'active' | 'paused_by_user' | 'paused_by_error';
  statusMessage: string | null;
  lastDeliveredAt: Date | null;
  lagSeconds: number | null;
  createdAt: Date;
  updatedAt: Date;
};

export let mapManagementInstanceAiGatewayLogDrainsUpdateOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayLogDrainsUpdateOutput>(
    [
      'secret_hint',
      'signing_secret',
      [
        'filter',
        0,
        [
          1,
          [
            'token_ids',
            'consumer_ids',
            'virtual_model_ids',
            'rule_ids',
            'provider_connection_ids',
            'connection_owner',
            'cache_hit'
          ]
        ]
      ],
      'include_content',
      'status_message',
      'last_delivered_at',
      'lag_seconds',
      'created_at',
      'updated_at'
    ],
    1
  );

export type ManagementInstanceAiGatewayLogDrainsUpdateBody = {
  name?: string | undefined;
  config?: Record<string, any> | undefined;
  secret?: Record<string, any> | undefined;
  filter?:
    | {
        tokenIds?: string[] | undefined;
        consumerIds?: string[] | undefined;
        models?: string[] | undefined;
        virtualModelIds?: string[] | undefined;
        ruleIds?: string[] | undefined;
        providers?: string[] | undefined;
        providerConnectionIds?: string[] | undefined;
        connectionOwner?: 'customer' | 'platform' | undefined;
        statuses?:
          ('succeeded' | 'failed' | 'cancelled' | 'rejected')[] | undefined;
        sources?: ('api' | 'playground')[] | undefined;
        cacheHit?: boolean | undefined;
        guardrail?:
          | {
              check?: string | undefined;
              action?: 'block' | 'redact' | 'flag' | undefined;
            }
          | undefined;
      }
    | undefined;
  includeContent?: boolean | undefined;
  status?: 'active' | 'paused' | undefined;
};

export let mapManagementInstanceAiGatewayLogDrainsUpdateBody =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayLogDrainsUpdateBody>([
    [
      'filter',
      0,
      [
        1,
        [
          'token_ids',
          'consumer_ids',
          'virtual_model_ids',
          'rule_ids',
          'provider_connection_ids',
          'connection_owner',
          'cache_hit'
        ]
      ]
    ],
    'include_content'
  ]);
