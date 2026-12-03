import type {
  GatewayLimitTrippedPayload,
  GatewayLimitTripScope,
  GatewayPrincipal
} from '@mtsrc/ai-gateway-spec';
import { microUsdPerUsd, type LimitRule } from './rules';
import type { LimitStore } from './store';

let expiryGraceMs = 60_000;

let tripScopes: Record<LimitRule['scope'], GatewayLimitTripScope> = {
  token: 'token',
  consumer: 'consumer',
  assignment: 'group',
  instance: 'instance',
  project: 'plan'
};

export let limitTripPayload = (d: {
  principal: GatewayPrincipal;
  rule: LimitRule;
  at: number;
}): GatewayLimitTrippedPayload => ({
  scope: tripScopes[d.rule.scope],
  limitIds: d.rule.limitIds,
  metric: d.rule.metric == 'spend' ? 'spend_usd' : d.rule.metric,
  amount: d.rule.metric == 'spend' ? d.rule.amount / microUsdPerUsd : d.rule.amount,
  windowStart: new Date(d.rule.window.start).toISOString(),
  windowEnd: new Date(d.rule.window.end).toISOString(),
  trippedAt: new Date(d.at).toISOString(),
  gatewayTokenId: d.principal.token.id,
  consumerRef: d.principal.consumer?.ref ?? null
});

export type LimitTripRecorder = ReturnType<typeof createLimitTripRecorder>;

// A hot limit rejects many requests per window; only the first one per rule and window is recorded.
export let createLimitTripRecorder = (d: {
  store: LimitStore;
  record: (trip: { instanceId: string; payload: GatewayLimitTrippedPayload }) => Promise<void>;
}) => ({
  tripped: async (trip: { principal: GatewayPrincipal; rule: LimitRule; at: number }) => {
    let first = await d.store.claim({
      key: `aigw:lim:trip:${trip.rule.key}`,
      expiresAt: trip.rule.window.end + expiryGraceMs
    });
    if (!first) return;

    await d.record({
      instanceId: trip.principal.instance.id,
      payload: limitTripPayload(trip)
    });
  }
});
