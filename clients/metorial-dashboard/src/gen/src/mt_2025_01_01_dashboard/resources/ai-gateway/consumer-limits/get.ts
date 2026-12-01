import { mapObject } from '@metorial/util-resource-mapper/compact';

export type AiGatewayConsumerLimitsGetOutput = {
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

export let mapAiGatewayConsumerLimitsGetOutput =
  /* @__PURE__ */ mapObject<AiGatewayConsumerLimitsGetOutput>(
    [
      ['limits', 0, [2, [1, [['window_start', 1, 4], 'resets_at']]]],
      'updated_at'
    ],
    1
  );
