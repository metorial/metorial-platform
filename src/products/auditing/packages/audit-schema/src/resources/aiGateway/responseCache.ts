import { v } from '@lowerdeck/validation';
import { resource } from '../../_lib/resource';

export let aiGatewayResponseCacheAuditResource = resource({
  name: 'ai_gateway_response_cache',
  payload: v.typedAny<{
    tokenId: string | null;
    purged: number;
  }>('ai_gateway_response_cache'),
  presenter: undefined,
  actions: {
    purge: true
  }
});
