import { useOrganization } from '@metorial/e2e';
import { db } from '@metorial/db';
import { loadOrganizationFixture } from '@metorial/e2e/db';
import { runPurgePage, type PurgePlan } from '@metorial/db-purge';
import { describe, expect, it } from 'vitest';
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
