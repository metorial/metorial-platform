import { v } from '@lowerdeck/validation';
import { resource } from '../../_lib/resource';

export let aiGatewayConsumerLimitsAuditResource = resource({
  name: 'ai_gateway_consumer_limits',
  payload: v.typedAny<{
    consumerId: string;
    limits: unknown[];
  }>('ai_gateway_consumer_limits'),
  presenter: undefined,
  actions: {
    update: true
  }
});
