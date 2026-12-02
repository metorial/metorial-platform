import type { PurgeCascadeGuard, PurgePlan, PurgePlanStep } from './planner';

export let PURGE_CHUNK_SIZE = 500;

export interface PurgeCursor {
  step: number;
}

type Delegate = {
  findMany: (args: Record<string, unknown>) => Promise<Record<string, unknown>[]>;
  deleteMany: (args: Record<string, unknown>) => Promise<{ count: number }>;
  updateMany: (args: Record<string, unknown>) => Promise<{ count: number }>;
};

let keyWhere = (idFields: string[], rows: Record<string, unknown>[]) => {
  if (idFields.length === 1) {
    let idField = idFields[0]!;
    return { [idField]: { in: rows.map(row => row[idField]) } };
  }
  return {
    OR: rows.map(row => Object.fromEntries(idFields.map(field => [field, row[field]])))
  };
};

let getDelegate = (client: unknown, name: string) => {
  let delegate = (client as Record<string, Delegate>)[name];
  if (!delegate) throw new Error(`db-purge: client has no delegate ${name}`);
  return delegate;
};

// The database would delete every row that cascades from the rows we are about to delete. Each
// of those rows must be part of the plan itself; anything else (another tenant's row, a shared
// row, a retained row) aborts the purge before a single row is lost.
let assertCascadesStayInScope = async (d: {
  client: unknown;
  step: PurgePlanStep & { kind: 'delete' };
  rows: Record<string, unknown>[];
  rootOid: bigint;
}) => {
  let targetKey = keyWhere(d.step.idFields, d.rows);

  for (let guard of d.step.cascadeGuards) {
    let delegate = getDelegate(d.client, guard.delegate);
    let select = Object.fromEntries(guard.idFields.map(field => [field, true]));
    let referencing = { [guard.field]: { is: targetKey } };

    for (let skip = 0; ; skip += PURGE_CHUNK_SIZE) {
      let dependents = await delegate.findMany({
        where: referencing,
        select,
        orderBy: guard.idFields.map(field => ({ [field]: 'asc' })),
        skip,
        take: PURGE_CHUNK_SIZE
      });
      if (!dependents.length) break;

      let inScope = guard.where
        ? await delegate.findMany({
            where: { AND: [keyWhere(guard.idFields, dependents), guard.where(d.rootOid)] },
            select
          })
        : [];

      if (inScope.length !== dependents.length) {
        throw new CascadeOutOfScopeError(d.step.model, guard);
      }
      if (dependents.length < PURGE_CHUNK_SIZE) break;
    }
  }
};

export class CascadeOutOfScopeError extends Error {
  override name = 'CascadeOutOfScopeError';

  constructor(
    readonly model: string,
    readonly guard: PurgeCascadeGuard
  ) {
    super(
      `db-purge: deleting ${model} would cascade into ${guard.model} rows (via ${guard.model}.${guard.field}) that are outside the purge scope`
    );
  }
}

let assertRootOid: (rootOid: unknown) => asserts rootOid is bigint = rootOid => {
  if (typeof rootOid !== 'bigint' || rootOid <= 0n) {
    throw new Error(
      `db-purge: refusing to purge without a valid root oid (got ${String(rootOid)})`
    );
  }
};

let runStepChunks = async (d: {
  client: unknown;
  plan: PurgePlan;
  step: PurgePlanStep;
  rootOid: bigint;
  maxChunks: number;
}) => {
  let delegate = getDelegate(d.client, d.step.delegate);

  let step = d.step;
  assertRootOid(d.rootOid);
  let where = step.where(d.rootOid);
  let beforeDelete =
    step.kind === 'delete' ? d.plan.rules[step.model]?.beforeDelete : undefined;
  let select = beforeDelete
    ? undefined
    : Object.fromEntries(step.idFields.map(field => [field, true]));

  let deleted = 0;

  for (let chunk = 0; chunk < d.maxChunks; chunk++) {
    let rows = await delegate.findMany({
      where:
        step.kind === 'nullify'
          ? { AND: [where, { OR: step.fields.map(field => ({ [field]: { not: null } })) }] }
          : where,
      select,
      take: PURGE_CHUNK_SIZE
    });
    if (!rows.length) return { deleted, hasMore: false };

    if (step.kind === 'nullify') {
      await delegate.updateMany({
        where: keyWhere(step.idFields, rows),
        data: Object.fromEntries(step.fields.map(field => [field, null]))
      });
    } else {
      await assertCascadesStayInScope({ client: d.client, step, rows, rootOid: d.rootOid });
      if (beforeDelete) await beforeDelete(rows);
      let result = await delegate.deleteMany({ where: keyWhere(step.idFields, rows) });
      deleted += result.count;
    }

    if (rows.length < PURGE_CHUNK_SIZE) return { deleted, hasMore: false };
  }

  return { deleted, hasMore: true };
};

// Runs a bounded slice of the plan. Call again with the returned cursor while `hasMore` is set;
// every step is idempotent, so a crashed slice can simply be re-run from the last cursor.
export let runPurgePage = async (d: {
  client: unknown;
  plan: PurgePlan;
  rootOid: bigint;
  cursor?: PurgeCursor | null;
  maxChunks?: number;
}): Promise<{ hasMore: boolean; cursor: PurgeCursor; deleted: number }> => {
  assertRootOid(d.rootOid);
  let index = d.cursor?.step ?? 0;
  let step = d.plan.steps[index];
  if (!step) return { hasMore: false, cursor: { step: index }, deleted: 0 };

  let result = await runStepChunks({
    client: d.client,
    plan: d.plan,
    step,
    rootOid: d.rootOid,
    maxChunks: d.maxChunks ?? 20
  });

  let nextIndex = result.hasMore ? index : index + 1;
  return {
    hasMore: nextIndex < d.plan.steps.length,
    cursor: { step: nextIndex },
    deleted: result.deleted
  };
};
