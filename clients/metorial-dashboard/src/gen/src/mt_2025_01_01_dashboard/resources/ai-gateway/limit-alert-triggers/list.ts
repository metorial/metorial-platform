import { createMapper } from '@metorial/util-resource-mapper/compact';

export type AiGatewayLimitAlertTriggersListOutput = {
  object: 'list';
  items: {
    object: 'ai_gateway.limit_alert_trigger';
    id: string;
    limitAlertId: string | null;
    metric: 'requests' | 'tokens' | 'spend_usd';
    threshold: number;
    used: number;
    amount: number;
    enforced: boolean;
    windowStart: Date;
    windowEnd: Date;
    notified: boolean;
    deliveredAt: Date | null;
    deliveryError: string | null;
    recipientCount: number | null;
    createdAt: Date;
  }[];
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapAiGatewayLimitAlertTriggersListOutput =
  /* @__PURE__ */ createMapper<AiGatewayLimitAlertTriggersListOutput>(
    [
      7,
      [
        1,
        [
          'limit_alert_id',
          ['window_start', 1, 4],
          ['window_end', 1, 4],
          'delivered_at',
          'delivery_error',
          'recipient_count',
          'created_at'
        ]
      ]
    ],
    1
  );

export type AiGatewayLimitAlertTriggersListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & {
  id?: string | string[] | undefined;
  limitAlertId?: string | string[] | undefined;
  delivered?: boolean | undefined;
  createdAt?: { gt?: Date | undefined; lt?: Date | undefined } | undefined;
};

export let mapAiGatewayLimitAlertTriggersListQuery =
  /* @__PURE__ */ createMapper<AiGatewayLimitAlertTriggersListQuery>([
    3,
    [[0, [1, ['limit_alert_id', ['created_at', 1, 5]]]]]
  ]);
