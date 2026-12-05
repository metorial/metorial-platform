import { runPurgePage } from './executor';
import type { PurgePlan } from './planner';

export type PurgeRoot =
  | { kind: 'plan'; client: unknown; plan: PurgePlan; oid: bigint }
  | { kind: 'custom'; run: () => Promise<{ hasMore: boolean; deleted: number }> };

// Walks a fixed list of purge roots one bounded page at a time. The list must be stable between
// calls (roots are only tombstoned or deleted by the trailing custom roots), because the cursor
// stores a position in it.
export let runPurgeRoots = async (
  roots: PurgeRoot[],
  cursor: Record<string, unknown> | null
) => {
  let rootIndex = Number(cursor?.root ?? 0);
  let root = roots[rootIndex];
  if (!root) return { hasMore: false, deleted: 0 };

  let next = (deleted: number, hasMoreInRoot: boolean, step: number) =>
    hasMoreInRoot
      ? { hasMore: true, cursor: { root: rootIndex, step }, deleted }
      : {
          hasMore: rootIndex + 1 < roots.length,
          cursor: { root: rootIndex + 1, step: 0 },
          deleted
        };

  if (root.kind === 'custom') {
    let result = await root.run();
    return next(result.deleted, result.hasMore, 0);
  }

  let result = await runPurgePage({
    client: root.client,
    plan: root.plan,
    rootOid: root.oid,
    cursor: { step: Number(cursor?.step ?? 0) }
  });
  return next(result.deleted, result.hasMore, result.cursor.step);
};
