import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayCachePurgeOutput = {
  object: 'ai_gateway.response_cache.purge';
  tokenId: string | null;
  purgedCount: number;
};

export let mapManagementInstanceAiGatewayCachePurgeOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayCachePurgeOutput>([
    'token_id',
    'purged_count'
  ]);

export type ManagementInstanceAiGatewayCachePurgeBody = {
  tokenId?: string | undefined;
};

export let mapManagementInstanceAiGatewayCachePurgeBody =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayCachePurgeBody>([
    'token_id'
  ]);
