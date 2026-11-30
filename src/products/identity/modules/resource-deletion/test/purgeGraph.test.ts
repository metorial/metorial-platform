import { loadPurgeGraph } from '@metorial/db-purge/src/generate';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { purgeGraph as coreGraph } from '../src/generated/corePurgeGraph';
import { purgeGraph as integrationsGraph } from '../src/generated/integrationsPurgeGraph';
import { corePlans, integrationsPlans } from '../src/lib/plans';

let oss = join(__dirname, '../../../../..');

describe('generated purge graphs', () => {
  it.each([
    ['core', coreGraph, 'metorial/db/prisma/schema'],
    ['integrations', integrationsGraph, 'metorial/products/integrations/db/prisma/schema']
  ])(
    '%s graph matches the Prisma schema (run `bun run generate:purge-graphs`)',
    async (_name, graph, dir) => {
      expect(graph).toEqual(await loadPurgeGraph(join(oss, dir)));
    }
  );
});

// Every model in these lists is deleted when its root is purged. A schema change that adds,
// removes or re-links a tenant-owned table changes the list; review that the new table really is
// tenant data (or add a retain rule in src/lib/plans.ts) before updating the snapshot.
describe('purge coverage', () => {
  let summarize = (plans: Record<string, { steps: { kind: string; model: string }[] }>) =>
    Object.fromEntries(
      Object.entries(plans).map(([root, plan]) => [
        root,
        plan.steps.map(step => `${step.kind}:${step.model}`)
      ])
    );

  it('core', () => {
    expect(summarize(corePlans)).toMatchSnapshot();
  });

  it('integrations', () => {
    expect(summarize(integrationsPlans)).toMatchSnapshot();
  });
});

describe('purge plans match the generated Prisma client', () => {
  it('only plan models the client can delete from', async () => {
    let { db } = await import('@metorial/db');
    let missing = Object.values(corePlans)
      .flatMap(plan => plan.steps)
      .filter(step => !(step.delegate in db))
      .map(step => step.model);
    expect([...new Set(missing)]).toEqual([]);
  });
});
