import { eventually, uniqueEmail, uniqueId, useOrganization } from '@metorial/e2e';
import {
  agentTracking,
  createConsumer,
  createIngestKey,
  storedLinks,
  trackedConsumer,
  trackedInstance,
  trackedOrganization
} from '@metorial/agent-tracking-e2e';
import { ID } from '@metorial/db';
import { db, loadOrganizationFixture, type OrganizationFixture } from '@metorial/e2e/db';
import { beforeAll, describe, expect, it } from 'vitest';
import { agentTrackingSettingsService, withInstanceScope } from '../src';
import { syncedEntitySources } from '../src/lib/mapping';
import { reconcileSingleQueue } from '../src/queues/reconcile';

let waitOptions = { timeoutMs: 90_000, intervalMs: 1_000 };

let reconcile = (organizationId: string) => reconcileSingleQueue.add({ organizationId });

let createSyncedConsumer = async (fixture: OrganizationFixture) => {
  let consumer = await createConsumer(fixture);
  let entity = await eventually(
    () => trackedConsumer({ organizationId: fixture.organization.id }, consumer.id),
    waitOptions
  );

  return { consumer, entity };
};

let staleEntity = (organizationId: string, kind: keyof typeof syncedEntitySources) =>
  agentTracking().entity.upsert({
    organizationId,
    kind,
    source: syncedEntitySources[kind],
    ref: uniqueId(`removed-${kind}`),
    name: uniqueId('Removed')
  });

let staleRoster = async (organizationId: string) =>
  await Promise.all(
    (['user', 'device', 'agent'] as const).map(kind => staleEntity(organizationId, kind))
  );

let entityStatus = async (organizationId: string, entity: { id: string }) =>
  (
    await agentTracking().entity.list({
      organizationId,
      ids: [entity.id],
      statuses: ['managed', 'discovered', 'merged', 'archived']
    })
  ).items[0]?.status;

let waitForArchived = (organizationId: string, entities: { id: string }[]) =>
  eventually(async () => {
    for (let entity of entities) {
      expect(await entityStatus(organizationId, entity)).toBe('archived');
    }
  }, waitOptions);

let rosterEntities = async (organizationId: string) =>
  (
    await agentTracking().entity.list({
      organizationId,
      kinds: ['user', 'device', 'agent'],
      statuses: ['managed', 'discovered', 'merged', 'archived'],
      limit: 100
    })
  ).items
    .map(entity => ({ id: entity.id, ref: entity.ref, status: entity.status }))
    .sort((a, b) => a.id.localeCompare(b.id));

// The device scan runs last in a roster backfill and its watermark is the time the scan started.
let waitForRosterBackfill = (organizationId: string, startedAfter: Date) =>
  eventually(async () => {
    let checkpoint = await db.queueCheckpoint.findUnique({
      where: { queue: `agent-tracking/backfill/device/${organizationId}` }
    });
    expect(checkpoint?.processedThrough.getTime() ?? 0).toBeGreaterThanOrEqual(
      startedAfter.getTime()
    );
  }, waitOptions);

describe('module-agent-tracking-sync reconcile of members and agents', () => {
  let org = useOrganization();

  beforeAll(async () => {
    let issuedAt = new Date();
    await createIngestKey(org);

    await waitForRosterBackfill(org.ids.organizationId, issuedAt);
  }, 120_000);

  it('creates a member whose sync never reached agent tracking', async () => {
    let fixture = await loadOrganizationFixture(org.ids);

    // Written without the consumer services, so no lifecycle event or queue job syncs it.
    let consumer = await db.consumer.create({
      data: {
        id: await ID.generateId('consumer'),
        name: 'E2E Member',
        email: uniqueEmail('agent-tracking-reconcile'),
        organizationOid: fixture.organization.oid
      }
    });
    await expect(trackedConsumer(org.ids, consumer.id)).rejects.toMatchObject({
      data: { status: 404 }
    });

    await reconcile(org.ids.organizationId);

    let entity = await eventually(() => trackedConsumer(org.ids, consumer.id), waitOptions);
    expect(entity).toMatchObject({
      kind: 'user',
      source: 'metorial.consumer',
      ref: consumer.id,
      status: 'managed'
    });
  }, 180_000);

  it('archives members, devices and agents Metorial no longer has and keeps the ones it has', async () => {
    let fixture = await loadOrganizationFixture(org.ids);
    let kept = await createSyncedConsumer(fixture);
    let removed = await staleRoster(org.ids.organizationId);
    expect(removed.map(entity => entity.status)).toEqual(['managed', 'managed', 'managed']);

    await reconcile(org.ids.organizationId);

    await waitForArchived(org.ids.organizationId, removed);
    expect(await trackedConsumer(org.ids, kept.consumer.id)).toMatchObject({
      id: kept.entity.id,
      status: 'managed'
    });
  }, 180_000);

  it('changes nothing when it runs again', async () => {
    let fixture = await loadOrganizationFixture(org.ids);
    await createSyncedConsumer(fixture);
    let removed = await staleRoster(org.ids.organizationId);

    let firstRun = new Date();
    await reconcile(org.ids.organizationId);
    await waitForArchived(org.ids.organizationId, removed);
    await waitForRosterBackfill(org.ids.organizationId, firstRun);

    let before = await rosterEntities(org.ids.organizationId);
    let markers = await staleRoster(org.ids.organizationId);

    let secondRun = new Date();
    await reconcile(org.ids.organizationId);
    await waitForArchived(org.ids.organizationId, markers);
    await waitForRosterBackfill(org.ids.organizationId, secondRun);

    let markerIds = new Set(markers.map(entity => entity.id));
    expect(
      (await rosterEntities(org.ids.organizationId)).filter(
        entity => !markerIds.has(entity.id)
      )
    ).toEqual(before);
  }, 240_000);
});

describe('module-agent-tracking-sync reconcile of stored settings', () => {
  let org = useOrganization();

  it('pushes stored settings that never reached agent tracking', async () => {
    let fixture = await loadOrganizationFixture(org.ids);
    let applied = await agentTrackingSettingsService.updateInstanceSettings({
      organization: fixture.organization,
      project: fixture.project,
      instance: fixture.instance,
      auditScope: fixture.auditScope,
      input: { content: { mode: 'full' } }
    });
    expect(applied.serviceStatus).toBe('applied');

    await db.agentTrackingInstanceSettings.update({
      where: { instanceOid: fixture.instance.oid },
      data: { mode: 'basic' }
    });
    expect((await trackedInstance(org.ids)).settings).toMatchObject({
      contentPolicy: { defaultMode: 'full' }
    });

    await reconcile(org.ids.organizationId);

    await eventually(
      async () =>
        expect((await trackedInstance(org.ids)).settings).toMatchObject({
          contentPolicy: { defaultMode: 'basic' }
        }),
      waitOptions
    );
  }, 180_000);
});

describe('module-agent-tracking-sync reconcile of a deleted instance', () => {
  let org = useOrganization();

  it('archives an instance Metorial deleted and drops its link', async () => {
    let fixture = await loadOrganizationFixture(org.ids);
    await withInstanceScope(fixture, async () => {});
    expect((await trackedInstance(org.ids)).id).toBe(fixture.instance.id);

    await db.instance.update({
      where: { oid: fixture.instance.oid },
      data: { status: 'deleted' }
    });

    await reconcile(org.ids.organizationId);

    await eventually(
      async () => expect((await storedLinks(fixture)).instance).toBeNull(),
      waitOptions
    );
    await expect(trackedInstance(org.ids)).rejects.toMatchObject({ data: { status: 404 } });
    expect(await storedLinks(fixture)).toEqual({
      organization: expect.any(Date),
      project: expect.any(Date),
      instance: null
    });
  }, 180_000);
});

describe('module-agent-tracking-sync reconcile of a lost organization', () => {
  let org = useOrganization();

  it('drops every link of an organization agent tracking no longer holds, so the next use recreates it', async () => {
    let fixture = await loadOrganizationFixture(org.ids);
    await withInstanceScope(fixture, async () => {});
    await agentTracking().organization.archive({ organizationId: org.ids.organizationId });
    await expect(trackedOrganization(org.ids)).rejects.toMatchObject({
      data: { status: 404 }
    });

    await reconcile(org.ids.organizationId);

    await eventually(
      async () =>
        expect(await storedLinks(fixture)).toEqual({
          organization: null,
          project: null,
          instance: null
        }),
      waitOptions
    );

    await withInstanceScope(fixture, async () => {});
    expect((await trackedOrganization(org.ids)).id).toBe(org.ids.organizationId);
    expect((await trackedInstance(org.ids)).id).toBe(fixture.instance.id);
  }, 180_000);
});
