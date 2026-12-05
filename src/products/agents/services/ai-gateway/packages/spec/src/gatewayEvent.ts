export let gatewayEventTypes = [
  'ai_gateway.limit.tripped',
  'ai_gateway.provider_connection.status_changed',
  'ai_gateway.log_drain.paused'
] as const;

export type GatewayEventType = (typeof gatewayEventTypes)[number];

export type GatewayLimitTripScope = 'token' | 'consumer' | 'group' | 'instance' | 'plan';

export type GatewayLimitTrippedPayload = {
  scope: GatewayLimitTripScope;
  limitIds: string[];
  metric: 'requests' | 'tokens' | 'spend_usd';
  amount: number;
  windowStart: string;
  windowEnd: string;
  trippedAt: string;
  gatewayTokenId: string | null;
  consumerRef: string | null;
};

export type GatewayConnectionStatusChangedPayload = {
  connectionId: string;
  previousStatus: string;
  status: string;
  statusMessage: string | null;
};

export type GatewayLogDrainPausedPayload = {
  logDrainId: string;
  statusMessage: string | null;
};

export type GatewayEventPayloads = {
  'ai_gateway.limit.tripped': GatewayLimitTrippedPayload;
  'ai_gateway.provider_connection.status_changed': GatewayConnectionStatusChangedPayload;
  'ai_gateway.log_drain.paused': GatewayLogDrainPausedPayload;
};

export type GatewayEventPayload = GatewayEventPayloads[GatewayEventType];
