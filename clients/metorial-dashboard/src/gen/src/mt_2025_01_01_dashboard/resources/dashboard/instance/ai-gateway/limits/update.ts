import {
  createMapper,
  mapObject
} from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAiGatewayLimitsUpdateOutput = {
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

export let mapDashboardInstanceAiGatewayLimitsUpdateOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceAiGatewayLimitsUpdateOutput>(
    [
      ['window_start', 1, 4],
      'resets_at',
      'alert_count',
      'created_at',
      'updated_at'
    ],
    1
  );

export type DashboardInstanceAiGatewayLimitsUpdateBody = {
  name?: string | null | undefined;
  amount?: number | undefined;
  interval?: '1m' | '1h' | '1d' | '1mo' | undefined;
  mode?: 'enforce' | 'monitor' | undefined;
  enforced?: boolean | undefined;
};

export let mapDashboardInstanceAiGatewayLimitsUpdateBody =
  /* @__PURE__ */ createMapper<DashboardInstanceAiGatewayLimitsUpdateBody>(0);
