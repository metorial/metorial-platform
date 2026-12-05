import type {
  Destination,
  ExportEvent,
  Instance,
  Organization,
  Project,
  Source,
  Target
} from '@mtsrc/telemetry-export-db';
import type { ExportSourceDefinition, TargetHealth } from '@mtsrc/telemetry-export-spec';

export let organizationPresenter = (organization: Organization) => ({
  object: 'telemetry_export#organization' as const,
  id: organization.id,
  name: organization.name,
  archivedAt: organization.archivedAt,
  createdAt: organization.createdAt
});

export let projectPresenter = (project: Project) => ({
  object: 'telemetry_export#project' as const,
  id: project.id,
  name: project.name,
  archivedAt: project.archivedAt,
  createdAt: project.createdAt
});

export let instancePresenter = (instance: Instance) => ({
  object: 'telemetry_export#instance' as const,
  id: instance.id,
  name: instance.name,
  archivedAt: instance.archivedAt,
  createdAt: instance.createdAt
});

let targetHealth = (target: Target): TargetHealth => {
  if (target.isPausedDueToError) return 'paused';
  if (target.consecutiveErrorCount > 0) return 'failing';

  return 'healthy';
};

let healthRank: Record<TargetHealth, number> = { healthy: 0, failing: 1, paused: 2 };

export let targetPresenter = (
  target: Target & { source: Source; destination?: Destination }
) => ({
  object: 'telemetry_export#target' as const,
  id: target.id,
  sourceKind: target.source.kind,
  destinationId: target.destination?.id ?? null,
  health: targetHealth(target),
  pendingBatchCount: Number(
    target.source.headSeq > target.cursorSeq ? target.source.headSeq - target.cursorSeq : 0n
  ),
  deliveredRecordCount: Number(target.deliveredRecordCount),
  droppedRecordCount: Number(target.droppedRecordCount),
  consecutiveErrorCount: target.consecutiveErrorCount,
  lastErrorMessage: target.lastErrorMessage,
  lastErrorCode: target.lastErrorCode,
  lastErrorAt: target.lastErrorAt,
  failingSince: target.failingSince,
  pausedAt: target.isPausedDueToError ? target.pausedAt : null,
  nextAttemptAt: target.nextAttemptAt,
  lastDeliveredAt: target.lastDeliveredAt,
  createdAt: target.createdAt
});

export let destinationPresenter = (
  destination: Destination & { targets: (Target & { source: Source })[] }
) => {
  let targets = destination.targets.map(target => targetPresenter(target));
  let worst = targets.reduce<(typeof targets)[number] | null>(
    (current, target) =>
      !current || healthRank[target.health] > healthRank[current.health] ? target : current,
    null
  );
  let deliveredAt = targets
    .map(target => target.lastDeliveredAt)
    .filter((value): value is Date => !!value)
    .sort((a, b) => b.getTime() - a.getTime());
  let lastDeliveredAt: Date | null = deliveredAt.length ? deliveredAt[0]! : null;

  return {
    object: 'telemetry_export#destination' as const,
    id: destination.id,
    provider: destination.provider,
    name: destination.name,
    description: destination.description,
    status: destination.status,
    config: destination.configRedacted,
    health: {
      status: worst?.health ?? ('healthy' as TargetHealth),
      lastErrorMessage: worst && worst.health != 'healthy' ? worst.lastErrorMessage : null,
      lastErrorAt: worst && worst.health != 'healthy' ? worst.lastErrorAt : null,
      lastDeliveredAt
    },
    sourceKinds: targets.map(target => target.sourceKind),
    legacyAuditLogStreamId: destination.legacyAuditLogStreamId,
    deletedAt: destination.deletedAt,
    createdAt: destination.createdAt,
    updatedAt: destination.updatedAt
  };
};

export let sourcePresenter = (d: {
  definition: ExportSourceDefinition;
  source: (Source & { targets: (Target & { destination: Destination })[] }) | null;
}) => ({
  object: 'telemetry_export#source' as const,
  kind: d.definition.kind,
  name: d.definition.name,
  description: d.definition.description,
  available: d.definition.available,
  signals: d.definition.signals,
  scopeLevel: d.definition.scopeLevel,
  entitlement: d.definition.entitlement,
  id: d.source?.id ?? null,
  status: d.source?.status ?? ('inactive' as const),
  filter: d.source?.filter ?? {},
  destinationIds: d.source?.targets.map(target => target.destination.id) ?? [],
  targets:
    d.source?.targets.map(target => targetPresenter({ ...target, source: d.source! })) ?? [],
  createdAt: d.source?.createdAt ?? null,
  updatedAt: d.source?.updatedAt ?? null
});

export let exportEventPresenter = (
  event: ExportEvent & { target: (Target & { source: Source }) | null }
) => ({
  object: 'telemetry_export#event' as const,
  id: event.id,
  type: event.type,
  message: event.message,
  details: event.details ?? null,
  sourceKind: event.target?.source.kind ?? null,
  createdAt: event.createdAt
});
