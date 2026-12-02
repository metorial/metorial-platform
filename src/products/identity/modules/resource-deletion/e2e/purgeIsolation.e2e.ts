import { db as subspaceDb } from '@metorial-subspace/db';
import { useOrganization } from '@metorial/e2e';
import { db } from '@metorial/db';
import { loadOrganizationFixture } from '@metorial/e2e/db';
import { CascadeOutOfScopeError, runPurgePage, type PurgePlan } from '@metorial/db-purge';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { assertFinalCascadeInScope } from '../src/handlers/integrationsDb';
import { corePlans } from '../src/lib/plans';

let countRows = async (plan: PurgePlan, rootOid: bigint) => {
  let counts: Record<string, number> = {};
  for (let step of plan.steps) {
    if (step.kind !== 'delete') continue;
    let delegate = (
      db as unknown as Record<string, { count: (a: unknown) => Promise<number> }>
    )[step.delegate]!;
    counts[step.model] = await delegate.count({ where: step.where(rootOid) });
  }
  return counts;
};

let purge = async (plan: PurgePlan, rootOid: bigint) => {
  let cursor = { step: 0 };
  for (let i = 0; i < 10_000; i++) {
    let result = await runPurgePage({ client: db, plan, rootOid, cursor });
    cursor = result.cursor;
    if (!result.hasMore) return;
  }
  throw new Error('purge did not finish');
};

describe('module-resource-deletion purge isolation', () => {
  let target = useOrganization();
  let bystander = useOrganization();

  it('purging one organization leaves another organization untouched', async () => {
    let targetFixture = await loadOrganizationFixture(target.ids);
    let bystanderFixture = await loadOrganizationFixture(bystander.ids);

    let targetOid = targetFixture.organization.oid;
    let bystanderOid = bystanderFixture.organization.oid;

    let bystanderBefore = await countRows(corePlans.organization, bystanderOid);
    let targetBefore = await countRows(corePlans.organization, targetOid);
    expect(Object.values(bystanderBefore).some(count => count > 0)).toBe(true);
    expect(Object.values(targetBefore).some(count => count > 0)).toBe(true);

    let instances = await db.instance.findMany({ where: { organizationOid: targetOid } });
    let projects = await db.project.findMany({ where: { organizationOid: targetOid } });
    for (let instance of instances) await purge(corePlans.instance, instance.oid);
    for (let project of projects) await purge(corePlans.project, project.oid);
    await purge(corePlans.organization, targetOid);

    let bystanderAfter = await countRows(corePlans.organization, bystanderOid);
    let changed = Object.keys(bystanderBefore)
      .filter(model => bystanderAfter[model]! < bystanderBefore[model]!)
      .map(model => `${model}: ${bystanderBefore[model]} -> ${bystanderAfter[model]}`);
    expect(changed).toEqual([]);
    expect(
      Object.values(await countRows(corePlans.organization, targetOid)).every(
        count => count === 0
      )
    ).toBe(true);

    expect(await db.organization.findUnique({ where: { oid: targetOid } })).not.toBeNull();
    expect(await db.organization.findUnique({ where: { oid: bystanderOid } })).not.toBeNull();
    expect(
      await db.instance.count({ where: { organizationOid: bystanderOid } })
    ).toBeGreaterThan(0);
  });
});

let createStore = async (instance: { oid: bigint; projectOid: bigint }) =>
  db.store.create({
    data: {
      id: `e2e_store_${randomUUID()}`,
      name: 'Purge isolation store',
      projectOid: instance.projectOid,
      instanceOid: instance.oid
    }
  });

let createTemplate = async (d: {
  sourceStoreOid: bigint;
  owner: { oid: bigint; projectOid: bigint } | null;
}) =>
  db.storeTemplate.create({
    data: {
      id: `e2e_store_template_${randomUUID()}`,
      name: 'Purge isolation template',
      type: 'linked_store',
      sourceStoreOid: d.sourceStoreOid,
      projectOid: d.owner?.projectOid ?? null,
      instanceOid: d.owner?.oid ?? null
    }
  });

describe('module-resource-deletion purge isolation: cascades', () => {
  describe("an instance's own derived rows", () => {
    let target = useOrganization();
    let bystander = useOrganization();

    it('are purged with the instance while the other tenant keeps its rows', async () => {
      let { instance } = await loadOrganizationFixture(target.ids);
      let { instance: other } = await loadOrganizationFixture(bystander.ids);

      let store = await createStore(instance);
      let template = await createTemplate({ sourceStoreOid: store.oid, owner: instance });
      let otherStore = await createStore(other);
      let otherTemplate = await createTemplate({
        sourceStoreOid: otherStore.oid,
        owner: other
      });

      await purge(corePlans.instance, instance.oid);

      expect(await db.store.findUnique({ where: { oid: store.oid } })).toBeNull();
      expect(await db.storeTemplate.findUnique({ where: { oid: template.oid } })).toBeNull();
      expect(await db.store.findUnique({ where: { oid: otherStore.oid } })).not.toBeNull();
      expect(
        await db.storeTemplate.findUnique({ where: { oid: otherTemplate.oid } })
      ).not.toBeNull();
    });
  });

  describe('a shared template built from an instance store', () => {
    let target = useOrganization();

    it('is never deleted: the purge stops before the store can cascade into it', async () => {
      let { instance } = await loadOrganizationFixture(target.ids);
      let store = await createStore(instance);
      let shared = await createTemplate({ sourceStoreOid: store.oid, owner: null });

      await expect(purge(corePlans.instance, instance.oid)).rejects.toBeInstanceOf(
        CascadeOutOfScopeError
      );

      expect(await db.storeTemplate.findUnique({ where: { oid: shared.oid } })).not.toBeNull();
      expect(await db.store.findUnique({ where: { oid: store.oid } })).not.toBeNull();
    });
  });

  describe("another organization's template built from an instance store", () => {
    let target = useOrganization();
    let bystander = useOrganization();

    it('is never deleted: the purge stops before the store can cascade into it', async () => {
      let { instance } = await loadOrganizationFixture(target.ids);
      let { instance: other } = await loadOrganizationFixture(bystander.ids);
      let store = await createStore(instance);
      let foreign = await createTemplate({ sourceStoreOid: store.oid, owner: other });

      for (let plan of [corePlans.instance, corePlans.project, corePlans.organization]) {
        let rootOid =
          plan === corePlans.instance
            ? instance.oid
            : plan === corePlans.project
              ? instance.projectOid
              : instance.organizationOid;
        await expect(purge(plan, rootOid)).rejects.toBeInstanceOf(CascadeOutOfScopeError);
      }

      expect(
        await db.storeTemplate.findUnique({ where: { oid: foreign.oid } })
      ).not.toBeNull();
      expect(await db.store.findUnique({ where: { oid: store.oid } })).not.toBeNull();
    });
  });
});

describe('module-resource-deletion purge isolation: integrations tenancy delete', () => {
  let target = useOrganization();
  let bystander = useOrganization();

  it("refuses to delete an environment or tenant that still carries another customer's mirrors", async () => {
    let { instance } = await loadOrganizationFixture(target.ids);
    let { instance: other } = await loadOrganizationFixture(bystander.ids);

    let mirror = await subspaceDb.instance.findUniqueOrThrow({
      where: { oid: instance.oid },
      include: { project: true }
    });
    let otherMirror = await subspaceDb.instance.findUniqueOrThrow({
      where: { oid: other.oid },
      include: { project: true }
    });

    await expect(
      assertFinalCascadeInScope(subspaceDb, {
        Environment: [mirror.environmentOid, otherMirror.environmentOid],
        Tenant: [],
        Instance: [instance.oid],
        Project: []
      })
    ).rejects.toThrow(/outside the deletion/);

    await expect(
      assertFinalCascadeInScope(subspaceDb, {
        Environment: [],
        Tenant: [mirror.project.tenantOid, otherMirror.project.tenantOid],
        Instance: [instance.oid],
        Project: [instance.projectOid]
      })
    ).rejects.toThrow(/outside the deletion/);
  });
});
