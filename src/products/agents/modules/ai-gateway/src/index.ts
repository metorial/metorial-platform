import './listeners/consumer';
import './listeners/scope';
import './listeners/spendAlertMembers';
import { registerFileContentDelegate } from '@metorial/module-file';
import { combineQueueProcessors } from '@metorial/queue';
import { aiGatewayExportDelegatorKey } from './lib/exportRef';
import { reconcileQueueProcessor } from './queues/reconcile';
import { consumerSyncQueueProcessor } from './queues/syncConsumer';
import { spendAlertDeliveryQueueProcessor } from './queues/spendAlertDelivery';
import { spendAlertMemberRemovalQueueProcessor } from './queues/spendAlertMemberRemoval';
import { syncScopeQueueProcessor } from './queues/syncScope';
import { aiGatewayExportService } from './services/aiGatewayExport';

export {
  getAiGateway,
  isAiGatewayEnabled,
  type AiGateway,
  type AiGatewayCatalogProvider,
  type AiGatewayInferenceLog,
  type AiGatewayConsumerLimits,
  type AiGatewayExport,
  type AiGatewayGuardrailPolicy,
  type AiGatewayGuardrailTest,
  type AiGatewayInstance,
  type AiGatewayLab,
  type AiGatewayLimitUsage,
  type AiGatewayLogDrain,
  type AiGatewayModel,
  type AiGatewayModelOffering,
  type AiGatewayProject,
  type AiGatewayProviderConnection,
  type AiGatewaySpendAlert,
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
export type { ScopedInstance } from './lib/scope';
export type {
  AiGatewayAlertMember,
  AiGatewayAlertMemberLookup
} from './lib/spendAlertMembers';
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
  spendAlertDeliveryQueueProcessor,
  spendAlertMemberRemovalQueueProcessor
]);
