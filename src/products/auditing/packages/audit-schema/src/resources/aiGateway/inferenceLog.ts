import { v } from '@lowerdeck/validation';
import { resource } from '../../_lib/resource';

export let aiGatewayInferenceLogAuditResource = resource({
  name: 'ai_gateway_inference_log',
  payload: v.typedAny<{
    id: string;
    requestedModel: string;
    status: string;
  }>('ai_gateway_inference_log'),
  presenter: undefined,
  actions: {
    delete: true
  }
});
