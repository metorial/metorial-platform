import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAiGatewayCachePurgeOutput = {
  object: 'ai_gateway.response_cache.purge';
  tokenId: string | null;
  purgedCount: number;
};

export let mapDashboardInstanceAiGatewayCachePurgeOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceAiGatewayCachePurgeOutput>([
    'token_id',
    'purged_count'
  ]);

export type DashboardInstanceAiGatewayCachePurgeBody = {
  tokenId?: string | undefined;
};

export let mapDashboardInstanceAiGatewayCachePurgeBody =
  /* @__PURE__ */ mapObject<DashboardInstanceAiGatewayCachePurgeBody>([
    'token_id'
  ]);
