import './upstream';
import { runQueueProcessors } from '@lowerdeck/queue';
import { accessQueueProcessor } from '@mtsrc/ai-gateway-module-access';
import { alertsQueueProcessor } from '@mtsrc/ai-gateway-module-alerts';
import { billingQueueProcessor } from '@mtsrc/ai-gateway-module-billing';
import { cacheQueueProcessor } from '@mtsrc/ai-gateway-module-cache';
import { catalogQueueProcessor, onCatalogWorkerStart } from '@mtsrc/ai-gateway-module-catalog';
import {
  credentialsQueueProcessor,
  startPlatformConnectionChecks
} from '@mtsrc/ai-gateway-module-credentials';
import { drainsQueueProcessor } from '@mtsrc/ai-gateway-module-drains';
import { erasureQueueProcessor } from '@mtsrc/ai-gateway-module-erasure';
import { exportsQueueProcessor } from '@mtsrc/ai-gateway-module-exports';
import { logsQueueProcessor } from '@mtsrc/ai-gateway-module-logs';

await runQueueProcessors([
  accessQueueProcessor,
  alertsQueueProcessor,
  catalogQueueProcessor,
  credentialsQueueProcessor,
  billingQueueProcessor,
  cacheQueueProcessor,
  drainsQueueProcessor,
  erasureQueueProcessor,
  exportsQueueProcessor,
  logsQueueProcessor
]);

startPlatformConnectionChecks();
await onCatalogWorkerStart();
