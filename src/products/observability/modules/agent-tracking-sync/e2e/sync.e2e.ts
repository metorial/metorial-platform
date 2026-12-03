import { eventually, uniqueId, useOrganization } from '@metorial/e2e';
import {
  agentTracking,
  createConsumer,
  storedLinks,
  trackedConsumer,
  trackedInstance,
  trackedOrganization
} from '@metorial/agent-tracking-e2e';
import { db, loadOrganizationFixture } from '@metorial/e2e/db';
import { describe, expect, it } from 'vitest';
import { agentTrackingSyncService, requireAgentTracking, withInstanceScope } from '../src';
import { pushInstanceScope } from '../src/lib/scope';

let trackedProject = (ids: { organizationId: string; projectId: string }) =>
  agentTracking().project.get({
    organizationId: ids.organizationId,
    projectId: ids.projectId
  });

describe('module-agent-tracking-sync scope and entities', () => {
  let org = useOrganization();

  it('creates an instance in the service on its first use only, then leaves it alone', async () => {
    let fixture = await loadOrganizationFixture(org.ids);
    await expect(trackedInstance(org.ids)).rejects.toMatchObject({ data: { status: 404 } });
    expect((await storedLinks(fixture)).instance).toBeNull();

    await withInstanceScope(fixture, async () => {});

    let links = await storedLinks(fixture);
    expect(links).toEqual({
      organization: expect.any(Date),
      project: expect.any(Date),
      instance: expect.any(Date)
    });
    expect((await trackedInstance(org.ids)).id).toBe(fixture.instance.id);
    expect((await trackedProject(org.ids)).id).toBe(fixture.project.id);
    expect((await trackedOrganization(org.ids)).id).toBe(fixture.organization.id);

    let renamed = uniqueId('Renamed Instance');
    await withInstanceScope(
      { ...fixture, instance: { ...fixture.instance, name: renamed } },
      async () => {}
    );
    expect((await trackedInstance(org.ids)).name).not.toBe(renamed);
    expect(await storedLinks(fixture)).toEqual(links);
  });

  it('pushes the names Metorial holds to every level and keeps the links', async () => {
    let fixture = await loadOrganizationFixture(org.ids);
    let names = {
      organization: uniqueId('Renamed Organization'),
      project: uniqueId('Renamed Project'),
      instance: uniqueId('Renamed Instance')
    };
    await db.organization.update({
      where: { oid: fixture.organization.oid },
      data: { agentTrackingLinkedAt: null }
    });
    await db.project.update({
      where: { oid: fixture.project.oid },
      data: { agentTrackingLinkedAt: null }
    });

    await pushInstanceScope({
      agentTracking: requireAgentTracking(),
      organization: { ...fixture.organization, name: names.organization },
      project: { ...fixture.project, name: names.project },
      instance: { ...fixture.instance, name: names.instance }
    });

    expect(await trackedInstance(org.ids)).toMatchObject({
      id: fixture.instance.id,
      name: names.instance
    });
    expect(await trackedOrganization(org.ids)).toMatchObject({ name: names.organization });
    expect(await trackedProject(org.ids)).toMatchObject({ name: names.project });

    expect(await storedLinks(fixture)).toEqual({
      organization: expect.any(Date),
      project: expect.any(Date),
      instance: expect.any(Date)
    });
  });

  it('relinks an instance the service archived and repeats the call once', async () => {
    let fixture = await loadOrganizationFixture(org.ids);
    await withInstanceScope(fixture, async () => {});
    await agentTracking().instance.archive({
      organizationId: org.ids.organizationId,
      instanceId: fixture.instance.id
    });

    let attempts = 0;
    let remote = await withInstanceScope(fixture, async () => {
      attempts++;

      return await agentTracking().instance.get({
        organizationId: org.ids.organizationId,
        instanceId: fixture.instance.id
      });
    });

    expect(attempts).toBe(2);
    expect(remote).toMatchObject({ id: fixture.instance.id, archivedAt: null });
    expect((await storedLinks(fixture)).instance).toEqual(expect.any(Date));
  });

  it('syncs a new consumer and brings it back when the roster is backfilled', async () => {
    let fixture = await loadOrganizationFixture(org.ids);
    let consumer = await createConsumer(fixture);

    let synced = await eventually(() => trackedConsumer(org.ids, consumer.id), {
      timeoutMs: 60_000,
      intervalMs: 500
    });

    let archived = await agentTracking().entity.archive({
      organizationId: org.ids.organizationId,
      entityId: synced.id
    });
    expect(archived.status).toBe('archived');

    await agentTrackingSyncService.backfillRoster({ organization: fixture.organization });

    await eventually(
      async () => {
        let entity = await trackedConsumer(org.ids, consumer.id);
        expect(entity.id).toBe(synced.id);
        expect(entity.status).not.toBe('archived');
      },
      { timeoutMs: 90_000, intervalMs: 1_000 }
    );
  }, 180_000);
});
