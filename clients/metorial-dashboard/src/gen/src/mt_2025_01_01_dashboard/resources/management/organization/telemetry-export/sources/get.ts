import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementOrganizationTelemetryExportSourcesGetOutput = {
  object: 'organization.telemetry_export.source';
  kind: 'audit_logs' | 'agent_tracking' | 'ai_gateway';
  organizationId: string;
  name: string;
  description: string;
  available: boolean;
  signals: ('log' | 'span' | 'metric')[];
  status: 'active' | 'inactive';
  filter: { projectIds: string[]; instanceIds: string[]; types: string[] };
  destinationIds: string[];
  targets: {
    object: 'organization.telemetry_export.target';
    destinationId: string | null;
    sourceKind: 'audit_logs' | 'agent_tracking' | 'ai_gateway';
    health: 'healthy' | 'failing' | 'paused';
    pendingBatchCount: number;
    deliveredRecordCount: number;
    droppedRecordCount: number;
    consecutiveErrorCount: number;
    lastErrorMessage: string | null;
    lastErrorCode: string | null;
    lastErrorAt: Date | null;
    failingSince: Date | null;
    pausedAt: Date | null;
    nextAttemptAt: Date | null;
    lastDeliveredAt: Date | null;
    createdAt: Date;
  }[];
  createdAt: Date | null;
  updatedAt: Date | null;
};

export let mapManagementOrganizationTelemetryExportSourcesGetOutput =
  /* @__PURE__ */ mapObject<ManagementOrganizationTelemetryExportSourcesGetOutput>(
    [
      'organization_id',
      ['filter', 0, [1, ['project_ids', 'instance_ids']]],
      'destination_ids',
      [
        'targets',
        0,
        [
          2,
          [
            1,
            [
              'destination_id',
              'source_kind',
              'pending_batch_count',
              'delivered_record_count',
              'dropped_record_count',
              'consecutive_error_count',
              'last_error_message',
              'last_error_code',
              'last_error_at',
              ['failing_since', 1, 4],
              'paused_at',
              'next_attempt_at',
              'last_delivered_at',
              'created_at'
            ]
          ]
        ]
      ],
      'created_at',
      'updated_at'
    ],
    1
  );
