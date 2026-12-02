import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayLogDrainsListOutput = {
  object: 'list';
  items: {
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
  }[];
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapManagementInstanceAiGatewayLogDrainsListOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayLogDrainsListOutput>(
    [
      7,
      [
        1,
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
        ]
      ]
    ],
    1
  );

export type ManagementInstanceAiGatewayLogDrainsListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & {
  id?: string | string[] | undefined;
  provider?:
    | 'webhook'
    | 'otlp'
    | 'datadog'
    | 'splunk'
    | 's3'
    | ('webhook' | 'otlp' | 'datadog' | 'splunk' | 's3')[]
    | undefined;
  status?:
    | 'active'
    | 'paused_by_user'
    | 'paused_by_error'
    | ('active' | 'paused_by_user' | 'paused_by_error')[]
    | undefined;
};

export let mapManagementInstanceAiGatewayLogDrainsListQuery =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayLogDrainsListQuery>(
    0
  );
