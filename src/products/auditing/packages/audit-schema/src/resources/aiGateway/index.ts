import { resourceSet } from '../../_lib/resource';
import { aiGatewayAlertRecipientAuditResource } from './alertRecipient';
import { aiGatewayConfigAuditResource } from './config';
import { aiGatewayExportAuditResource } from './export';
import { aiGatewayInferenceLogAuditResource } from './inferenceLog';
import { aiGatewayLimitAuditResource } from './limit';
import { aiGatewayLimitAlertAuditResource } from './limitAlert';
import { aiGatewayLogDrainAuditResource } from './logDrain';
import { aiGatewayModelAccessPolicyAuditResource } from './modelAccessPolicy';
import { aiGatewayModelAccessRuleAuditResource } from './modelAccessRule';
import { aiGatewayProviderConnectionAuditResource } from './providerConnection';
import { aiGatewayResponseCacheAuditResource } from './responseCache';
import { aiGatewayRulesetAuditResource } from './ruleset';
import { aiGatewayRulesetAssignmentAuditResource } from './rulesetAssignment';
import { aiGatewayTokenAuditResource } from './token';
import { aiGatewayVirtualModelAuditResource } from './virtualModel';

export let aiGatewayResources = resourceSet({
  ai_gateway_config: aiGatewayConfigAuditResource,
  ai_gateway_token: aiGatewayTokenAuditResource,
  ai_gateway_ruleset: aiGatewayRulesetAuditResource,
  ai_gateway_ruleset_assignment: aiGatewayRulesetAssignmentAuditResource,
  ai_gateway_limit: aiGatewayLimitAuditResource,
  ai_gateway_limit_alert: aiGatewayLimitAlertAuditResource,
  ai_gateway_model_access_rule: aiGatewayModelAccessRuleAuditResource,
  ai_gateway_model_access_policy: aiGatewayModelAccessPolicyAuditResource,
  ai_gateway_alert_recipient: aiGatewayAlertRecipientAuditResource,
  ai_gateway_provider_connection: aiGatewayProviderConnectionAuditResource,
  ai_gateway_virtual_model: aiGatewayVirtualModelAuditResource,
  ai_gateway_export: aiGatewayExportAuditResource,
  ai_gateway_log_drain: aiGatewayLogDrainAuditResource,
  ai_gateway_inference_log: aiGatewayInferenceLogAuditResource,
  ai_gateway_response_cache: aiGatewayResponseCacheAuditResource
});
