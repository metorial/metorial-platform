import { combineQueueProcessors } from '@lowerdeck/queue';
import { exportExpirationProcessors } from './queues/exportExpiration';
import { exportPartProcessor } from './queues/exportPart';
import { exportStalledProcessors } from './queues/exportStalled';

export {
  exportExpirationCron,
  exportExpirationManyQueue,
  exportExpirationSingleQueue
} from './queues/exportExpiration';
export { exportPartQueue, runExportPart, type ExportPartOutcome } from './queues/exportPart';
export { exportStalledCron } from './queues/exportStalled';
export { setExportStore, type ExportStore, type ExportUpload } from './lib/store';
export * from './services/gatewayExport';

export let exportsQueueProcessor = combineQueueProcessors([
  exportPartProcessor,
  exportStalledProcessors,
  exportExpirationProcessors
]);
