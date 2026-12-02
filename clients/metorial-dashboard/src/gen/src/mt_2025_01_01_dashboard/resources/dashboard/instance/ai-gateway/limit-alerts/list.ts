import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAiGatewayLimitAlertsListOutput = {
  object: 'list';
  items: {
    object: 'ai_gateway.limit_alert';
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
    limit: {
      id: string;
      name: string | null;
      metric: 'requests' | 'tokens' | 'spend_usd';
      amount: number;
      interval: '1m' | '1h' | '1d' | '1mo';
      mode: 'enforce' | 'monitor';
      used: number | null;
      windowStart: Date | null;
      resetsAt: Date | null;
    };
    thresholds: number[];
    enabled: boolean;
    status: 'active' | 'disabled' | 'no_recipients';
    recipients: {
      object: 'organization.member#preview';
      id: string;
      name: string;
      email: string;
      role: 'admin' | 'member';
    }[];
    recipientCount: number;
    lastTrigger: {
      threshold: number;
      used: number;
      createdAt: Date;
      deliveredAt: Date | null;
    } | null;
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

export let mapDashboardInstanceAiGatewayLimitAlertsListOutput =
  /* @__PURE__ */ createMapper<DashboardInstanceAiGatewayLimitAlertsListOutput>(
    [
      7,
      [
        1,
        [
          ['limit', 0, [1, [['window_start', 1, 4], 'resets_at']]],
          'recipient_count',
          ['last_trigger', 1, [1, ['created_at', 'delivered_at']]],
          'created_at',
          'updated_at'
        ]
      ]
    ],
    1
  );

export type DashboardInstanceAiGatewayLimitAlertsListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & {
  limitId?: string | string[] | undefined;
  scope?:
    | 'instance'
    | 'token'
    | 'consumer'
    | ('instance' | 'token' | 'consumer')[]
    | undefined;
  tokenId?: string | string[] | undefined;
  consumerId?: string | string[] | undefined;
  enabled?: boolean | undefined;
  memberId?: string | string[] | undefined;
  id?: string | string[] | undefined;
};

export let mapDashboardInstanceAiGatewayLimitAlertsListQuery =
  /* @__PURE__ */ createMapper<DashboardInstanceAiGatewayLimitAlertsListQuery>([
    3,
    [[0, [1, ['limit_id', 'token_id', 'consumer_id', 'member_id']]]]
  ]);
