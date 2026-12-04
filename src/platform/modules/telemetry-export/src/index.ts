import './listeners/scope';
import { combineQueueProcessors } from '@metorial/queue';
import { auditProducerQueueProcessor } from './queues/auditProducer';
import { migrationQueueProcessor } from './queues/migration';
import { reconcileQueueProcessor } from './queues/reconcile';
import { syncScopeQueueProcessor } from './queues/syncScope';

export {
  getTelemetryExport,
  isTelemetryExportEnabled,
  type TelemetryExport,
  type TelemetryExportDestination,
  type TelemetryExportEvent,
  type TelemetryExportSource,
  type TelemetryExportTarget
} from './lib/client';
export {
  assertUsesLegacyAuditLogStreams,
  assertUsesTelemetryExport,
  getTelemetryExportMode,
  usesTelemetryExport,
  type TelemetryExportMode
} from './lib/mode';
export * from './services';
export {
  destinationProviders as telemetryExportDestinationProviders,
  destinationStatuses as telemetryExportDestinationStatuses,
  sourceKinds as telemetryExportSourceKinds,
  sourceStatuses as telemetryExportSourceStatuses,
  type DestinationProvider as TelemetryExportDestinationProvider,
  type SourceKind as TelemetryExportSourceKind
} from '@mtsrc/telemetry-export-spec';

export let telemetryExportQueueProcessor = combineQueueProcessors([
  syncScopeQueueProcessor,
  reconcileQueueProcessor,
  auditProducerQueueProcessor,
  migrationQueueProcessor
]);
