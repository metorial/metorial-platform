import {
  createMapper,
  mapObject
} from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayConsumerLimitsUpdateOutput = {
  object: 'ai_gateway.consumer_limits';
  consumer: {
    object: 'consumer#preview';
    id: string;
    name: string;
    email: string;
  } | null;
  limits: {
    id: string;
    metric: 'requests' | 'tokens' | 'spend_usd';
    amount: number;
    interval: '1m' | '1h' | '1d' | '1mo';
    mode: 'enforce' | 'monitor';
    used: number | null;
    windowStart: Date | null;
    resetsAt: Date | null;
  }[];
  updatedAt: Date | null;
};

export let mapManagementInstanceAiGatewayConsumerLimitsUpdateOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayConsumerLimitsUpdateOutput>(
    [
      ['limits', 0, [2, [1, [['window_start', 1, 4], 'resets_at']]]],
      'updated_at'
    ],
    1
  );

export type ManagementInstanceAiGatewayConsumerLimitsUpdateBody = {
  limits: {
    id?: string | undefined;
    metric: 'requests' | 'tokens' | 'spend_usd';
    amount: number;
    interval: '1m' | '1h' | '1d' | '1mo';
    mode: 'enforce' | 'monitor';
  }[];
};

export let mapManagementInstanceAiGatewayConsumerLimitsUpdateBody =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayConsumerLimitsUpdateBody>(
    0
  );
