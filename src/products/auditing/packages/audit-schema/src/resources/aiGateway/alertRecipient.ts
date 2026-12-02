import { v } from '@lowerdeck/validation';
import { resource } from '../../_lib/resource';

export let aiGatewayAlertRecipientAuditResource = resource({
  name: 'ai_gateway_alert_recipient',
  payload: v.typedAny<{
    id: string;
    limitAlertId: string | null;
    memberId: string;
  }>('ai_gateway_alert_recipient'),
  presenter: undefined,
  actions: {
    create: true,
    delete: true
  }
});
