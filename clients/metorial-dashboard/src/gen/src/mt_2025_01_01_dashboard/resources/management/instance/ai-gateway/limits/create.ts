import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayLimitsCreateOutput = {
  object: 'ai_gateway.limit';
  id: string;
  name: string | null;
  scope: 'instance' | 'token' | 'consumer' | 'ruleset';
  ruleset: {
    id: string;
    kind: 'global' | 'shared' | 'custom';
    name: string | null;
  };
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
  pool: 'member' | 'shared';
  enforced: boolean;
  used: number | null;
  windowStart: Date | null;
  resetsAt: Date | null;
  alertCount: number;
  createdAt: Date;
  updatedAt: Date;
};

export let mapManagementInstanceAiGatewayLimitsCreateOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayLimitsCreateOutput>(
    [
      ['window_start', 1, 4],
      'resets_at',
      'alert_count',
      'created_at',
      'updated_at'
    ],
    1
  );

export type ManagementInstanceAiGatewayLimitsCreateBody = {
  scope: 'instance' | 'token' | 'consumer' | 'ruleset';
  tokenId?: string | undefined;
  consumerId?: string | undefined;
  rulesetId?: string | undefined;
  name?: string | undefined;
  metric: 'requests' | 'tokens' | 'spend_usd';
  amount: number;
  interval: '1m' | '1h' | '1d' | '1mo';
  mode?: 'enforce' | 'monitor' | undefined;
  pool?: 'member' | 'shared' | undefined;
  enforced?: boolean | undefined;
};

export let mapManagementInstanceAiGatewayLimitsCreateBody =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayLimitsCreateBody>([
    'token_id',
    'consumer_id',
    'ruleset_id'
  ]);
