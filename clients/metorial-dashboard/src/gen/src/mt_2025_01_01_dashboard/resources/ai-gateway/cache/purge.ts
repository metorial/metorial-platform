import { mapObject } from '@metorial/util-resource-mapper/compact';

export type AiGatewayCachePurgeOutput = {
  object: 'ai_gateway.response_cache.purge';
  tokenId: string | null;
  purgedCount: number;
};

export let mapAiGatewayCachePurgeOutput =
  /* @__PURE__ */ mapObject<AiGatewayCachePurgeOutput>([
    'token_id',
    'purged_count'
  ]);

export type AiGatewayCachePurgeBody = { tokenId?: string | undefined };

export let mapAiGatewayCachePurgeBody =
  /* @__PURE__ */ mapObject<AiGatewayCachePurgeBody>(['token_id']);
