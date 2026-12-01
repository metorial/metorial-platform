import { resourceSet } from '../../_lib/resource';
import { aiGatewayConfigAuditResource } from './config';
import { aiGatewayConsumerLimitsAuditResource } from './consumerLimits';
import { aiGatewayExportAuditResource } from './export';
import { aiGatewayLogDrainAuditResource } from './logDrain';
import { aiGatewayProviderConnectionAuditResource } from './providerConnection';
import { aiGatewayResponseCacheAuditResource } from './responseCache';
import { aiGatewaySpendAlertAuditResource } from './spendAlert';
import { aiGatewayTokenAuditResource } from './token';
import { aiGatewayVirtualModelAuditResource } from './virtualModel';

export let aiGatewayResources = resourceSet({
  ai_gateway_config: aiGatewayConfigAuditResource,
  ai_gateway_token: aiGatewayTokenAuditResource,
  ai_gateway_consumer_limits: aiGatewayConsumerLimitsAuditResource,
  ai_gateway_spend_alert: aiGatewaySpendAlertAuditResource,
  ai_gateway_provider_connection: aiGatewayProviderConnectionAuditResource,
  ai_gateway_virtual_model: aiGatewayVirtualModelAuditResource,
  ai_gateway_export: aiGatewayExportAuditResource,
  ai_gateway_log_drain: aiGatewayLogDrainAuditResource,
  ai_gateway_response_cache: aiGatewayResponseCacheAuditResource
});
