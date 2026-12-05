import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayLogDrainsRotateSecretOutput = {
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

export let mapManagementInstanceAiGatewayLogDrainsRotateSecretOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayLogDrainsRotateSecretOutput>(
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
