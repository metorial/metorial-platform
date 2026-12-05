import { toPublicInferenceLog } from '@mtsrc/ai-gateway-module-logs';
import type { InferenceContent, InferenceLogDocument } from '@mtsrc/ai-gateway-store';

// The public v1 shape, plus the scope ids the core API needs to check access and resolve consumers.
export let inferenceLogPresenter = (
  log: InferenceLogDocument,
  content?: InferenceContent | null
) => ({
  ...toPublicInferenceLog(log, { content }),
  object: 'ai_gateway#inference_log' as const,

  organizationId: log.organizationId,
  projectId: log.projectId,
  instanceId: log.instanceId,
  consumerRef: log.consumerRef ?? null
});
