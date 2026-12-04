import { runQueueProcessors } from '@lowerdeck/queue';
import { pipelineQueueProcessor } from '@mtsrc/telemetry-export-module-pipeline';

await runQueueProcessors([pipelineQueueProcessor]);
