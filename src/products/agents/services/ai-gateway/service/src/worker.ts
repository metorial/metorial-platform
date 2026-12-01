import './upstream';
import { runQueueProcessors } from '@lowerdeck/queue';
import { billingQueueProcessor } from '@mtsrc/ai-gateway-module-billing';
import { catalogQueueProcessor, onCatalogWorkerStart } from '@mtsrc/ai-gateway-module-catalog';
import {
  credentialsQueueProcessor,
  startPlatformConnectionChecks
} from '@mtsrc/ai-gateway-module-credentials';
import { erasureQueueProcessor } from '@mtsrc/ai-gateway-module-erasure';

await runQueueProcessors([
  catalogQueueProcessor,
  credentialsQueueProcessor,
  billingQueueProcessor,
  erasureQueueProcessor
]);

startPlatformConnectionChecks();
await onCatalogWorkerStart();
