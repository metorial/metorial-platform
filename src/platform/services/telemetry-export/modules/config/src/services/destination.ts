import { badRequestError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import {
  db,
  getId,
  type Destination,
  type DestinationStatus,
  type Organization
} from '@mtsrc/telemetry-export-db';
import {
  createTestRecord,
  encodeRecords,
  sanitizeDestinationConfig,
  sendBatches,
  toDestinationError,
  validateDestinationConfig
} from '@mtsrc/telemetry-export-destinations';
import type { DestinationProvider } from '@mtsrc/telemetry-export-spec';
import { requestDelivery } from '../lib/deliveryRequests';
import {
  createDestinationSecret,
  disableDestinationSecret,
  readDestinationSecret,
  updateDestinationSecret
} from '../lib/nebula';
import { forgetCachedConfig, getCachedConfig } from '../lib/secretCache';
import { exportEventService } from './exportEvent';

let maxDestinationsPerOrganization = 25;

export let destinationInclude = {
  targets: { include: { source: true } }
} as const;

class DestinationServiceImpl {
  async listDestinations(d: { organization: Organization }) {
    return await db.destination.findMany({
      where: { organizationOid: d.organization.oid, deletedAt: null },
      orderBy: { oid: 'asc' },
      include: destinationInclude
    });
  }

  async getDestination(d: { organization: Organization; destinationId: string }) {
    let destination = await db.destination.findFirst({
      where: { id: d.destinationId, organizationOid: d.organization.oid, deletedAt: null },
      include: destinationInclude
    });
    if (!destination) throw new ServiceError(notFoundError('destination'));

    return destination;
  }

  async createDestination(d: {
    organization: Organization;
    input: {
      provider: DestinationProvider;
      name: string;
      description?: string | null;
      status?: DestinationStatus;
      config: Record<string, unknown>;
      legacyAuditLogStreamId?: string;
    };
  }) {
    let config = validateDestinationConfig(d.input.provider, d.input.config);

    let count = await db.destination.count({
      where: { organizationOid: d.organization.oid, deletedAt: null }
    });
    if (count >= maxDestinationsPerOrganization) {
      throw new ServiceError(
        badRequestError({
          message: `An organization can have at most ${maxDestinationsPerOrganization} destinations.`,
          code: 'destination_limit_reached'
        })
      );
    }

    let ids = getId('destination');
    let nebulaSecretId = await createDestinationSecret({
      organization: d.organization,
      destinationId: ids.id,
      config
    });

    let destination = await db.destination.create({
      data: {
        ...ids,
        organizationOid: d.organization.oid,
        provider: d.input.provider,
        name: d.input.name,
        description: d.input.description ?? null,
        status: d.input.status ?? 'active',
        configRedacted: sanitizeDestinationConfig(d.input.provider, config),
        nebulaSecretId,
        legacyAuditLogStreamId: d.input.legacyAuditLogStreamId
      },
      include: destinationInclude
    });

    await exportEventService.record({
      organizationOid: d.organization.oid,
      destinationOid: destination.oid,
      type: d.input.legacyAuditLogStreamId ? 'destination_migrated' : 'destination_created',
      details: d.input.legacyAuditLogStreamId
        ? { legacyAuditLogStreamId: d.input.legacyAuditLogStreamId }
        : null
    });

    return destination;
  }

  async updateDestination(d: {
    organization: Organization;
    destination: Destination;
    input: {
      name?: string;
      description?: string | null;
      status?: DestinationStatus;
      config?: Record<string, unknown>;
    };
  }) {
    let configChanged = d.input.config !== undefined;
    let config = configChanged
      ? validateDestinationConfig(d.destination.provider, {
          ...(await this.readConfig({
            organization: d.organization,
            destination: d.destination
          })),
          ...d.input.config
        })
      : null;

    if (config) {
      await updateDestinationSecret({
        organization: d.organization,
        destinationId: d.destination.id,
        nebulaSecretId: d.destination.nebulaSecretId,
        config
      });
      forgetCachedConfig(d.destination.id);
    }

    let destination = await db.destination.update({
      where: { oid: d.destination.oid },
      data: {
        name: d.input.name,
        description: d.input.description,
        status: d.input.status,
        configRedacted: config
          ? sanitizeDestinationConfig(d.destination.provider, config)
          : undefined
      },
      include: destinationInclude
    });

    let statusChanged = d.input.status !== undefined && d.input.status != d.destination.status;

    if (statusChanged) {
      await exportEventService.record({
        organizationOid: d.organization.oid,
        destinationOid: destination.oid,
        type: destination.status == 'active' ? 'destination_enabled' : 'destination_disabled'
      });
    }

    if (configChanged || d.input.name !== undefined || d.input.description !== undefined) {
      await exportEventService.record({
        organizationOid: d.organization.oid,
        destinationOid: destination.oid,
        type: 'destination_updated',
        details: { configChanged }
      });
    }

    // New credentials or a re-enabled destination are a reason to retry right away.
    if (destination.status == 'active' && (statusChanged || configChanged)) {
      await db.target.updateMany({
        where: { destinationOid: destination.oid, isPausedDueToError: false },
        data: { nextAttemptAt: null }
      });
      await requestDelivery(destination.targets.map(target => target.oid));
    }

    return destination;
  }

  async deleteDestination(d: { organization: Organization; destination: Destination }) {
    let destination = await db.destination.update({
      where: { oid: d.destination.oid },
      data: { deletedAt: new Date(), status: 'disabled' },
      include: destinationInclude
    });

    await db.target.deleteMany({ where: { destinationOid: destination.oid } });

    await disableDestinationSecret({
      organization: d.organization,
      nebulaSecretId: d.destination.nebulaSecretId
    }).catch(error => console.warn('Failed to disable destination secret', error));
    forgetCachedConfig(d.destination.id);

    return { ...destination, targets: [] };
  }

  async resumeDestination(d: { organization: Organization; destination: Destination }) {
    let targets = await db.target.findMany({
      where: { destinationOid: d.destination.oid }
    });

    await db.target.updateMany({
      where: { destinationOid: d.destination.oid },
      data: {
        isPausedDueToError: false,
        pausedAt: null,
        failingSince: null,
        consecutiveErrorCount: 0,
        nextAttemptAt: null
      }
    });

    await exportEventService.record({
      organizationOid: d.organization.oid,
      destinationOid: d.destination.oid,
      type: 'destination_resumed'
    });

    await requestDelivery(targets.map(target => target.oid));

    return await this.getDestination({
      organization: d.organization,
      destinationId: d.destination.id
    });
  }

  async testDestination(d: { organization: Organization; destination: Destination }) {
    let config = await this.readConfig(d);
    let record = createTestRecord({ organizationId: d.organization.id });

    try {
      let plan = encodeRecords({
        provider: d.destination.provider,
        config,
        records: [{ record, meta: null }]
      });
      await sendBatches({ provider: d.destination.provider, config, batches: plan.batches });
    } catch (caught) {
      let error = toDestinationError(caught);

      await exportEventService.record({
        organizationOid: d.organization.oid,
        destinationOid: d.destination.oid,
        type: 'test_failed',
        message: error.message,
        details: { kind: error.kind, ...error.details }
      });

      return {
        success: false as const,
        error: { message: error.message, kind: error.kind, ...error.details }
      };
    }

    await exportEventService.record({
      organizationOid: d.organization.oid,
      destinationOid: d.destination.oid,
      type: 'test_succeeded'
    });

    return { success: true as const, error: null };
  }

  async readConfig(d: { organization: Organization; destination: Destination }) {
    return await getCachedConfig(d.destination, () =>
      readDestinationSecret({
        organization: d.organization,
        destinationId: d.destination.id,
        nebulaSecretId: d.destination.nebulaSecretId,
        note: `Telemetry export delivery to ${d.destination.id}`
      })
    );
  }

  async resolveDestinationIds(d: { organization: Organization; destinationIds: string[] }) {
    let ids = [...new Set(d.destinationIds)];

    let destinations = await db.destination.findMany({
      where: { id: { in: ids }, organizationOid: d.organization.oid, deletedAt: null }
    });
    if (destinations.length != ids.length)
      throw new ServiceError(notFoundError('destination'));

    return destinations;
  }
}

export let destinationService = Service.create(
  'destinationService',
  () => new DestinationServiceImpl()
).build();
