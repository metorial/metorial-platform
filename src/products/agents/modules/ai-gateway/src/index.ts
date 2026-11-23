import './listeners/scope';
import './listeners/spendAlertMembers';
import { registerFileContentDelegate } from '@metorial/module-file';
import { combineQueueProcessors } from '@metorial/queue';
import { aiGatewayExportDelegatorKey } from './lib/exportRef';
import { reconcileQueueProcessor } from './queues/reconcile';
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
  aiGatewayExportFormats,
  aiGatewayExportGroupBys,
  aiGatewayExportIntervals,
  aiGatewayExportKinds,
  aiGatewayExportSources,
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
    type: 'stream',
    ...(await aiGatewayExportService.open({ file }))
  })
});

export let aiGatewayQueueProcessor = combineQueueProcessors([
  syncScopeQueueProcessor,
  reconcileQueueProcessor,
  spendAlertDeliveryQueueProcessor,
  spendAlertMemberRemovalQueueProcessor
]);
