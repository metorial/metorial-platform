import { runQueueProcessors } from '@lowerdeck/queue';
import { attachmentQueues } from './queues/attachment';
import { callbackQueues } from './queues/callback';
import { cleanupProcessors } from './queues/cron/cleanup';
import { deploymentQueues } from './queues/deployment';
import { discoveryQueues } from './queues/discovery';
import { errorQueues } from './queues/error';
import { instanceQueues } from './queues/instance';
import { reconcileEventIdsQueue } from './queues/instance/reconcileEventIds';
import { registryQueues } from './queues/registry';
import { retentionQueues } from './queues/retention';
import { tenantPurgeProcessors } from './queues/tenant/purge';
import { triggerQueues } from './queues/trigger';
import { startTriggerGatewayManager } from './queues/trigger/gateway';
import { webhookQueues } from './queues/webhook';

await reconcileEventIdsQueue.add({});

startTriggerGatewayManager();

await runQueueProcessors([
  attachmentQueues,
  errorQueues,
  registryQueues,
  deploymentQueues,
  discoveryQueues,
  instanceQueues,
  cleanupProcessors,
  retentionQueues,
  webhookQueues,
  triggerQueues,
  callbackQueues,
  tenantPurgeProcessors
]);
