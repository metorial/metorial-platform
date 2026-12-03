import './listeners/consumer';
import './listeners/consumerGroup';
import './listeners/scope';
import './listeners/limitAlertMembers';
import { registerFileContentDelegate } from '@metorial/module-file';
import { combineQueueProcessors } from '@metorial/queue';
import { aiGatewayExportDelegatorKey } from './lib/exportRef';
import { limitAlertDeliveryQueueProcessor } from './queues/limitAlertDelivery';
import { limitAlertMemberRemovalQueueProcessor } from './queues/limitAlertMemberRemoval';
import { reconcileQueueProcessor } from './queues/reconcile';
import { consumerGroupSyncQueueProcessor } from './queues/syncConsumerGroup';
import { consumerSyncQueueProcessor } from './queues/syncConsumer';
import { syncScopeQueueProcessor } from './queues/syncScope';
import { aiGatewayExportService } from './services/aiGatewayExport';

export {
  getAiGateway,
  isAiGatewayEnabled,
  type AiGateway,
  type AiGatewayCatalogProvider,
  type AiGatewayInferenceLog,
  type AiGatewayExport,
  type AiGatewayGuardrailPolicy,
  type AiGatewayGuardrailTest,
  type AiGatewayInstance,
  type AiGatewayLab,
  type AiGatewayInstanceAlertRecipient,
  type AiGatewayConsumerGroup,
  type AiGatewayEffectiveRules,
  type AiGatewayLimit,
  type AiGatewayLimitAlert,
  type AiGatewayLimitAlertRecipient,
  type AiGatewayModelAccessEvaluation,
  type AiGatewayModelAccessPolicy,
  type AiGatewayModelAccessRule,
  type AiGatewayModelAccessRuleBatch,
  type AiGatewayModelAccessTarget,
  type AiGatewayLimitAlertTrigger,
  type AiGatewayLimitUsage,
  type AiGatewayLogDrain,
  type AiGatewayModel,
  type AiGatewayModelOffering,
  type AiGatewayProject,
  type AiGatewayProviderConnection,
  type AiGatewayRuleset,
  type AiGatewayRulesetAssignment,
  type AiGatewayToken,
  type AiGatewayVirtualModel,
  type AiGatewayVirtualModelTemplate,
  type AiGatewayVirtualModelVersion
} from './lib/client';
export {
  aiGatewayExportDelegatorKey,
  aiGatewayExportFilterSources,
  aiGatewayExportFilterStatuses,
  aiGatewayExportFormats,
  aiGatewayExportGroupBys,
  aiGatewayExportIntervals,
  aiGatewayExportKinds,
  aiGatewayExportStatuses,
  type AiGatewayExportFormat,
  type AiGatewayExportKind
} from './lib/exportRef';
export type { AiGatewayRulesetOwnerInput } from './lib/rulesetOwner';
export type { ScopedInstance } from './lib/scope';
export type { AiGatewayAlertMember, AiGatewayAlertMemberLookup } from './lib/alertMembers';
export * from './services';

void registerFileContentDelegate({
  key: aiGatewayExportDelegatorKey,
  resolve: async ({ file }) => ({
    type: 'redirect',
    ...(await aiGatewayExportService.getDownloadUrl({ file }))
  })
});

export let aiGatewayQueueProcessor = combineQueueProcessors([
  syncScopeQueueProcessor,
  reconcileQueueProcessor,
  consumerSyncQueueProcessor,
  consumerGroupSyncQueueProcessor,
  limitAlertDeliveryQueueProcessor,
  limitAlertMemberRemovalQueueProcessor
]);
