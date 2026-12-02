import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayLimitsListOutput = {
  object: 'list';
  items: {
    object: 'ai_gateway.limit';
    id: string;
    name: string | null;
    scope: 'instance' | 'token' | 'consumer';
    token: { id: string; name: string } | null;
    consumer: {
      object: 'consumer#preview';
      id: string;
      name: string;
      email: string;
    } | null;
    metric: 'requests' | 'tokens' | 'spend_usd';
    amount: number;
    interval: '1m' | '1h' | '1d' | '1mo';
    mode: 'enforce' | 'monitor';
    used: number | null;
    windowStart: Date | null;
    resetsAt: Date | null;
    alertCount: number;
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

export let mapManagementInstanceAiGatewayLimitsListOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayLimitsListOutput>(
    [
      7,
      [
        1,
        [
          ['window_start', 1, 4],
          'resets_at',
          'alert_count',
          'created_at',
          'updated_at'
        ]
      ]
    ],
    1
  );

export type ManagementInstanceAiGatewayLimitsListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & {
  scope?:
    | 'instance'
    | 'token'
    | 'consumer'
    | ('instance' | 'token' | 'consumer')[]
    | undefined;
  tokenId?: string | string[] | undefined;
  consumerId?: string | string[] | undefined;
  metric?:
    | 'requests'
    | 'tokens'
    | 'spend_usd'
    | ('requests' | 'tokens' | 'spend_usd')[]
    | undefined;
  mode?: 'enforce' | 'monitor' | ('enforce' | 'monitor')[] | undefined;
  id?: string | string[] | undefined;
};

export let mapManagementInstanceAiGatewayLimitsListQuery =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayLimitsListQuery>([
    3,
    [[0, [1, ['token_id', 'consumer_id']]]]
  ]);
