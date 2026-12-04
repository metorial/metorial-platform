import { Service } from '@lowerdeck/service';
import { db, type Organization } from '@mtsrc/telemetry-export-db';
import type { DestinationProvider } from '@mtsrc/telemetry-export-spec';
import { destinationService } from './destination';
import { sourceService } from './source';

export type LegacyStreamInput = {
  legacyAuditLogStreamId: string;
  provider: DestinationProvider;
  name: string;
  config: Record<string, unknown>;
  enabled: boolean;
  isPausedDueToError: boolean;
  errorMessage?: string | null;
  skipThroughSourceKey?: string | null;
};

class MigrationServiceImpl {
  // Idempotent: a destination that was already imported for a stream is reused, and targets that
  // already exist keep their cursor, so a retried migration never duplicates or rewinds anything.
  async importLegacyAuditLogStreams(d: {
    organization: Organization;
    streams: LegacyStreamInput[];
  }) {
    let destinations = [];

    for (let stream of d.streams) {
      let existing = await db.destination.findUnique({
        where: { legacyAuditLogStreamId: stream.legacyAuditLogStreamId }
      });

      destinations.push({
        stream,
        destination:
          existing && !existing.deletedAt
            ? existing
            : await destinationService.createDestination({
                organization: d.organization,
                input: {
                  provider: stream.provider,
                  name: stream.name,
                  status: stream.enabled ? 'active' : 'disabled',
                  config: stream.config,
                  legacyAuditLogStreamId: stream.legacyAuditLogStreamId
                }
              })
      });
    }

    let current = await sourceService.getSource({
      organization: d.organization,
      kind: 'audit_logs'
    });

    let currentTargets = (current.source?.targets ?? []).map(target => ({
      destinationId: target.destination.id
    }));

    let migratedTargets = destinations
      .filter(
        ({ destination }) => !currentTargets.some(t => t.destinationId == destination.id)
      )
      .map(({ stream, destination }) => ({
        destinationId: destination.id,
        skipThroughSourceKey: stream.skipThroughSourceKey ?? null,
        isPausedDueToError: stream.isPausedDueToError,
        lastErrorMessage: stream.errorMessage ?? null
      }));

    let source = await sourceService.updateSource({
      organization: d.organization,
      kind: 'audit_logs',
      input: {
        status: 'active',
        targets: [...currentTargets, ...migratedTargets]
      }
    });

    return {
      source,
      destinations: destinations.map(({ stream, destination }) => ({
        legacyAuditLogStreamId: stream.legacyAuditLogStreamId,
        destinationId: destination.id
      }))
    };
  }
}

export let migrationService = Service.create(
  'migrationService',
  () => new MigrationServiceImpl()
).build();
