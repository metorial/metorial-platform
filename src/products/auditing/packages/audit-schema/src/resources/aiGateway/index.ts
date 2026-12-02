import { resourceSet } from '../../_lib/resource';
import { aiGatewayAlertRecipientAuditResource } from './alertRecipient';
import { aiGatewayConfigAuditResource } from './config';
import { aiGatewayExportAuditResource } from './export';
import { aiGatewayInferenceLogAuditResource } from './inferenceLog';
import { aiGatewayLimitAuditResource } from './limit';
import { aiGatewayLimitAlertAuditResource } from './limitAlert';
import { aiGatewayLogDrainAuditResource } from './logDrain';
import { aiGatewayProviderConnectionAuditResource } from './providerConnection';
import { aiGatewayResponseCacheAuditResource } from './responseCache';
import { aiGatewayTokenAuditResource } from './token';
import { aiGatewayVirtualModelAuditResource } from './virtualModel';

export let aiGatewayResources = resourceSet({
  ai_gateway_config: aiGatewayConfigAuditResource,
  ai_gateway_token: aiGatewayTokenAuditResource,
  ai_gateway_limit: aiGatewayLimitAuditResource,
  ai_gateway_limit_alert: aiGatewayLimitAlertAuditResource,
  ai_gateway_alert_recipient: aiGatewayAlertRecipientAuditResource,
  ai_gateway_provider_connection: aiGatewayProviderConnectionAuditResource,
  ai_gateway_virtual_model: aiGatewayVirtualModelAuditResource,
  ai_gateway_export: aiGatewayExportAuditResource,
  ai_gateway_log_drain: aiGatewayLogDrainAuditResource,
  ai_gateway_inference_log: aiGatewayInferenceLogAuditResource,
  ai_gateway_response_cache: aiGatewayResponseCacheAuditResource
});
