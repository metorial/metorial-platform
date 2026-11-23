import { v } from '@lowerdeck/validation';
import { resource } from '../../_lib/resource';

export let aiGatewaySpendAlertAuditResource = resource({
  name: 'ai_gateway_spend_alert',
  payload: v.typedAny<{
    id: string;
    scope: 'instance' | 'token' | 'consumer';
    limitId: string;
    tokenId: string | null;
    consumerId: string | null;
    thresholds: number[];
    notifyAdmins: boolean;
    memberIds: string[];
    enabled: boolean;
  }>('ai_gateway_spend_alert'),
  presenter: undefined,
  actions: {
    create: true,
    update: true,
    delete: true
  }
});
