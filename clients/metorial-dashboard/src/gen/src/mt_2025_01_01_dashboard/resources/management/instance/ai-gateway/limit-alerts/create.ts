import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayLimitAlertsCreateOutput = {
  object: 'ai_gateway.limit_alert';
  id: string;
  name: string | null;
  scope: 'instance' | 'token' | 'consumer' | 'ruleset';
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
};

export let mapManagementInstanceAiGatewayLimitAlertsCreateOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayLimitAlertsCreateOutput>(
    [
      ['limit', 0, [1, [['window_start', 1, 4], 'resets_at']]],
      'recipient_count',
      ['last_trigger', 1, [1, ['created_at', 'delivered_at']]],
      'created_at',
      'updated_at'
    ],
    1
  );

export type ManagementInstanceAiGatewayLimitAlertsCreateBody = {
  limitId: string;
  name?: string | undefined;
  thresholds: number[];
  enabled?: boolean | undefined;
  memberIds?: string[] | undefined;
};

export let mapManagementInstanceAiGatewayLimitAlertsCreateBody =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayLimitAlertsCreateBody>([
    'limit_id',
    'member_ids'
  ]);
