import { loadPurgeGraph } from '@metorial/db-purge/src/generate';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { purgeGraph as coreGraph } from '../src/generated/corePurgeGraph';
import { purgeGraph as integrationsGraph } from '../src/generated/integrationsPurgeGraph';
import {
  coreOwnership,
  corePlans,
  integrationsOwnership,
  integrationsPlans
} from '../src/lib/plans';

let sourceRoot = join(__dirname, '../../../../..');

describe('generated purge graphs', () => {
  it.each([
    ['core', coreGraph, 'platform/db/prisma/schema'],
    ['integrations', integrationsGraph, 'products/integrations/db/prisma/schema']
  ])(
    '%s graph matches the Prisma schema (run `bun run generate:purge-graphs`)',
    async (_name, graph, dir) => {
      expect(graph).toEqual(await loadPurgeGraph(join(sourceRoot, dir)));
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

let json = (value: unknown) =>
  JSON.stringify(value, (_key, v) => (typeof v === 'bigint' ? `${v}n` : v));

// Tenant isolation is enforced by the plan filters, so these hold for every table in every plan:
// a row that references a tenancy row outside the purged root is never selected, and every
// database cascade into a deleted table is checked against the plan before a chunk is deleted.
describe.each([
  [
    'core',
    coreGraph,
    corePlans,
    coreOwnership,
    ['Organization', 'Project', 'Instance', 'ResourceDeletion', 'ResourceDeletionStep']
  ],
  [
    'integrations',
    integrationsGraph,
    integrationsPlans,
    integrationsOwnership,
    ['Organization', 'Project', 'Instance', 'Environment', 'Tenant']
  ]
] as const)('%s purge isolation invariants', (_name, graph, plans, ownership, kept) => {
  let cases = Object.entries(plans).map(([root, plan]) => ({
    root,
    plan,
    owners: (ownership as Record<string, Record<string, unknown>>)[root]!
  }));

  it.each(cases)(
    '$root: every step is filtered by every tenancy reference',
    ({ plan, owners }) => {
      let missing = plan.steps.flatMap(step => {
        let where = json(step.where(123n));
        return graph[step.model]!.relations.filter(
          relation => relation.target !== step.model && relation.target in owners
        )
          .filter(relation => !where.includes(`"${relation.field}":{"is":`))
          .map(relation => `${step.kind}:${step.model}.${relation.field}`);
      });
      expect(missing).toEqual([]);
    }
  );

  it.each(cases)('$root: every cascade into a deleted table is guarded', ({ plan }) => {
    let unguarded = plan.steps.flatMap(step => {
      if (step.kind !== 'delete') return [];
      let guarded = new Set(step.cascadeGuards.map(guard => `${guard.model}.${guard.field}`));
      return Object.values(graph).flatMap(model =>
        model.relations
          .filter(
            relation => relation.target === step.model && relation.onDelete === 'Cascade'
          )
          .map(relation => `${model.name}.${relation.field}`)
          .filter(edge => !guarded.has(edge))
      );
    });
    expect(unguarded).toEqual([]);
  });

  it.each(cases)('$root: no unplanned table cascades from a deleted one', ({ plan }) => {
    let blocking = plan.steps.flatMap(step =>
      step.kind === 'delete'
        ? step.cascadeGuards
            .filter(guard => !guard.where)
            .map(guard => `${guard.model}.${guard.field} -> ${step.model}`)
        : []
    );
    expect(blocking).toEqual([]);
  });

  it.each(cases)('$root: never deletes a tenancy table or the deletion ledger', ({ plan }) => {
    let deleted = plan.steps.filter(step => step.kind === 'delete').map(step => step.model);
    expect(deleted.filter(model => (kept as readonly string[]).includes(model))).toEqual([]);
  });

  it.each(cases)('$root: every filter is anchored to the root oid', ({ plan }) => {
    let unanchored = plan.steps
      .filter(step => !json(step.where(987654321n)).includes('987654321n'))
      .map(step => `${step.kind}:${step.model}`);
    expect(unanchored).toEqual([]);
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
