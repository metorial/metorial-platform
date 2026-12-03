import { v } from '@lowerdeck/validation';
import { resource } from '../../_lib/resource';

export let aiGatewayLimitAlertAuditResource = resource({
  name: 'ai_gateway_limit_alert',
  payload: v.typedAny<{
    id: string;
    name: string | null;
    limitId: string;
    scope: 'instance' | 'token' | 'consumer' | 'ruleset';
    thresholds: number[];
    enabled: boolean;
  }>('ai_gateway_limit_alert'),
  presenter: undefined,
  actions: {
    create: true,
    update: true,
    delete: true
  }
});
