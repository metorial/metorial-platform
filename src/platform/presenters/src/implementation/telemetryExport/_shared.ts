import { v } from '@lowerdeck/validation';
import type { TelemetryExportTarget } from '@metorial/module-telemetry-export';

export let telemetryExportHealthStates = ['healthy', 'failing', 'paused'] as const;

export let telemetryExportSourceKinds = [
  'audit_logs',
  'agent_tracking',
  'ai_gateway'
] as const;

export let presentTelemetryExportTarget = (target: TelemetryExportTarget) => ({
  object: 'organization.telemetry_export.target' as const,

  destination_id: target.destinationId,
  source_kind: target.sourceKind,
  health: target.health,

  pending_batch_count: target.pendingBatchCount,
  delivered_record_count: target.deliveredRecordCount,
  dropped_record_count: target.droppedRecordCount,
  consecutive_error_count: target.consecutiveErrorCount,

  last_error_message: target.lastErrorMessage,
  last_error_code: target.lastErrorCode,
  last_error_at: target.lastErrorAt,
  failing_since: target.failingSince,
  paused_at: target.pausedAt,
  next_attempt_at: target.nextAttemptAt,
  last_delivered_at: target.lastDeliveredAt,
  created_at: target.createdAt
});

export let telemetryExportTargetSchema = v.object({
  object: v.literal('organization.telemetry_export.target', {
    description: "String representing the object's type"
  }),

  destination_id: v.nullable(
    v.string({ description: 'The ID of the destination this source exports to' })
  ),
  source_kind: v.enumOf(telemetryExportSourceKinds, {
    description: 'The kind of data exported through this connection'
  }),
  health: v.enumOf(telemetryExportHealthStates, {
    description:
      'Whether delivery works. `failing` retries with backoff, `paused` stopped after repeated errors and waits to be resumed.'
  }),

  pending_batch_count: v.number({
    description: 'Batches of records waiting to be delivered to the destination'
  }),
  delivered_record_count: v.number({
    description: 'Records delivered to the destination so far'
  }),
  dropped_record_count: v.number({
    description:
      'Records that were never delivered because the destination rejected them or they expired'
  }),
  consecutive_error_count: v.number({
    description: 'Failed delivery attempts since the last successful one'
  }),

  last_error_message: v.nullable(
    v.string({ description: 'The error of the last failed delivery attempt' })
  ),
  last_error_code: v.nullable(
    v.string({ description: 'A machine-readable code for the last delivery error' })
  ),
  last_error_at: v.nullable(v.date({ description: 'When delivery last failed' })),
  failing_since: v.nullable(
    v.date({ description: 'When the current run of failed deliveries started' })
  ),
  paused_at: v.nullable(
    v.date({ description: 'When delivery was paused after repeated errors' })
  ),
  next_attempt_at: v.nullable(
    v.date({ description: 'When delivery is retried next after a failure' })
  ),
  last_delivered_at: v.nullable(
    v.date({ description: 'When records were last delivered successfully' })
  ),
  created_at: v.date({ description: 'When the source started exporting to the destination' })
});
