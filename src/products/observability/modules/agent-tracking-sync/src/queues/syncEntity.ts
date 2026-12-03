import { db, type Organization } from '@metorial/db';
import { findDetectionTool } from '@metorial/model-catalog/detection';
import {
  consumerDeviceSettingsService,
  visibleDetectionWhere
} from '@metorial/module-consumer-core';
import { combineQueueProcessors, createQueue } from '@metorial/queue';
import { getAgentTracking, ignoreNotFound, type AgentTracking } from '../lib/client';
import { isAgentTrackingEnabledForOrganization } from '../lib/flag';
import { withOrganizationScope } from '../lib/scope';
import {
  archivableStatuses,
  clientAgentEntityInput,
  consumerEntityInput,
  consumerEntitySource,
  deviceEntityInput,
  deviceEntitySource,
  groupEntityInput,
  groupEntitySource,
  groupMembersWhere,
  isTeamGroup
} from '../lib/mapping';

export type EntitySyncTarget = { type: 'consumer' | 'device' | 'group'; id: string };

let consumerInclude = {
  organization: true,
  profiles: true,
  instanceConsumers: true
} as const;

let syncEntityLimiter = { max: 20, duration: 1000 };

let memberPageSize = 500;
let memberResolveConcurrency = 20;

export let backfillSyncEntityLimiter = { max: 10, duration: 1000 };

export let syncEntityQueue = createQueue<EntitySyncTarget>({
  name: 'agent-tracking/sync/entity',
  workerOpts: { concurrency: 5, limiter: syncEntityLimiter }
});

export let backfillSyncEntityQueue = createQueue<EntitySyncTarget>({
  name: 'agent-tracking/sync/entity/backfill',
  workerOpts: { concurrency: 2, limiter: backfillSyncEntityLimiter }
});

let archiveSyncedEntity = async (d: {
  agentTracking: AgentTracking;
  organization: Organization;
  kind: string;
  source: string;
  ref: string;
}) => {
  let entity = await ignoreNotFound(
    d.agentTracking.entity.getByRef({
      organizationId: d.organization.id,
      kind: d.kind,
      source: d.source,
      ref: d.ref
    })
  );
  if (!entity || entity.status == 'archived' || entity.status == 'merged') return;

  await ignoreNotFound(
    d.agentTracking.entity.archive({ organizationId: d.organization.id, entityId: entity.id })
  );
};

// An upsert also follows a merge to the surviving user.
let userEntityId = async (d: {
  agentTracking: AgentTracking;
  organization: Organization;
  consumerId: string;
}) => {
  let entity = await ignoreNotFound(
    d.agentTracking.entity.getByRef({
      organizationId: d.organization.id,
      kind: 'user',
      source: consumerEntitySource,
      ref: d.consumerId
    })
  );
  if (entity && (archivableStatuses as readonly string[]).includes(entity.status)) {
    return entity.id;
  }

  let consumer = await db.consumer.findUniqueOrThrow({
    where: { id: d.consumerId },
    include: { profiles: true, instanceConsumers: true }
  });
  let upserted = await d.agentTracking.entity.upsert(
    consumerEntityInput({ organization: d.organization, consumer })
  );

  return upserted.id;
};

let syncEntity = async (data: EntitySyncTarget) => {
  let agentTracking = getAgentTracking();
  if (!agentTracking) return;

  if (data.type == 'group') {
    let consumerGroup = await db.consumerGroup.findUnique({
      where: { id: data.id },
      include: { surface: { include: { organization: true } } }
    });
    if (!consumerGroup || consumerGroup.surface.organization.status != 'active') return;

    let { organization } = consumerGroup.surface;
    if (!(await isAgentTrackingEnabledForOrganization({ organization }))) return;

    if (!isTeamGroup(consumerGroup)) {
      await archiveSyncedEntity({
        agentTracking,
        organization,
        kind: 'team',
        source: groupEntitySource,
        ref: consumerGroup.id
      });
      return;
    }

    await withOrganizationScope({ organization }, async () => {
      let existing = await ignoreNotFound(
        agentTracking.entity.getByRef({
          organizationId: organization.id,
          kind: 'team',
          source: groupEntitySource,
          ref: consumerGroup.id
        })
      );

      let consumerIds = new Set<string>();
      let cursor: string | undefined;
      do {
        let profiles = await db.consumerProfile.findMany({
          where: {
            ...groupMembersWhere(consumerGroup),
            id: cursor ? { gt: cursor } : undefined
          },
          orderBy: { id: 'asc' },
          take: memberPageSize,
          select: { id: true, consumer: { select: { id: true } } }
        });
        for (let profile of profiles) consumerIds.add(profile.consumer.id);

        cursor =
          profiles.length == memberPageSize ? profiles[profiles.length - 1]!.id : undefined;
      } while (cursor);

      // A team is created with its first members and takes in their last 30 days of usage.
      // Later syncs must not backdate: the service would end a removed member's link 30 days
      // back too.
      if (!existing && !consumerIds.size) return;

      let pending = [...consumerIds];
      let userIds = new Set<string>();
      for (let i = 0; i < pending.length; i += memberResolveConcurrency) {
        let resolved = await Promise.all(
          pending
            .slice(i, i + memberResolveConcurrency)
            .map(consumerId => userEntityId({ agentTracking, organization, consumerId }))
        );
        for (let id of resolved) userIds.add(id);
      }

      let team = await agentTracking.entity.upsert(
        groupEntityInput({ organization, consumerGroup })
      );

      await agentTracking.link.replaceSet({
        organizationId: organization.id,
        toId: team.id,
        type: 'member_of',
        origin: 'sync',
        from: [...userIds].map(entityId => ({ entityId })),
        reach: existing ? 'from_now' : 'past_30_days'
      });
    });
    return;
  }

  if (data.type == 'consumer') {
    // Consumers merged into another one leave no row behind; the reconciler archives them.
    let consumer = await db.consumer.findUnique({
      where: { id: data.id },
      include: consumerInclude
    });
    if (!consumer || consumer.organization.status != 'active') return;

    let { organization } = consumer;
    if (!(await isAgentTrackingEnabledForOrganization({ organization }))) return;

    await withOrganizationScope({ organization }, async () => {
      await agentTracking.entity.upsert(consumerEntityInput({ organization, consumer }));
    });
    return;
  }

  let consumerDevice = await db.consumerDevice.findUnique({
    where: { id: data.id },
    include: {
      instance: { include: { organization: true, project: true } },
      consumerProfile: { include: { consumer: { include: consumerInclude } } },
      clients: {
        where: { reported: true, detected: true },
        include: { mcpClientType: true }
      },
      detections: { where: visibleDetectionWhere({ excludeStale: true }) }
    }
  });
  if (!consumerDevice || consumerDevice.instance.organization.status != 'active') return;

  let { organization } = consumerDevice.instance;
  if (!(await isAgentTrackingEnabledForOrganization({ organization }))) return;

  if (consumerDevice.status != 'active') {
    await archiveSyncedEntity({
      agentTracking,
      organization,
      kind: 'device',
      source: deviceEntitySource,
      ref: consumerDevice.id
    });
    return;
  }

  let detections =
    consumerDevice.detections.length &&
    (await consumerDeviceSettingsService.isAiToolDetectionActive({
      organization,
      project: consumerDevice.instance.project,
      instance: consumerDevice.instance
    }))
      ? consumerDevice.detections
      : [];

  await withOrganizationScope({ organization }, async () => {
    let user = await agentTracking.entity.upsert(
      consumerEntityInput({ organization, consumer: consumerDevice.consumerProfile.consumer })
    );
    let device = await agentTracking.entity.upsert(
      deviceEntityInput({ organization, consumerDevice })
    );

    await agentTracking.link.upsert({
      organizationId: organization.id,
      fromId: device.id,
      toId: user.id,
      type: 'owned_by',
      origin: 'sync',
      reach: 'from_now'
    });

    let agents = new Map(
      consumerDevice.clients.map(client => {
        let input = clientAgentEntityInput({ organization, client });
        return [input.ref, input];
      })
    );
    for (let detection of detections) {
      let tool = findDetectionTool(detection.toolKey);
      if (!tool) continue;

      let input = clientAgentEntityInput({
        organization,
        client: { name: tool.name, mcpClientType: { key: tool.key } }
      });
      if (!agents.has(input.ref)) agents.set(input.ref, input);
    }

    await Promise.all([...agents.values()].map(input => agentTracking.entity.upsert(input)));
  });
};

export let syncEntityQueueProcessor = combineQueueProcessors([
  syncEntityQueue.process(syncEntity),
  backfillSyncEntityQueue.process(syncEntity)
]);
