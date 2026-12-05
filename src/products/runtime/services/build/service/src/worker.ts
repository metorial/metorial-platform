import { runQueueProcessors } from '@lowerdeck/queue';
import { buildProviderProcessors } from './providers';
import { buildQueueProcessors } from './providers/_lib/queues';
import { deleteWorkflowProcessors } from './queues/deleteWorkflow';
import { deleteWorkflowArtifactProcessors } from './queues/deleteWorkflowArtifact';
import { deleteWorkflowRunProcessors } from './queues/deleteWorkflowRun';
import { purgeDeletedTenantProcessors } from './queues/purgeDeletedTenant';

await runQueueProcessors([
  deleteWorkflowProcessors,
  deleteWorkflowRunProcessors,
  deleteWorkflowArtifactProcessors,
  purgeDeletedTenantProcessors,
  buildProviderProcessors,
  buildQueueProcessors
]);
