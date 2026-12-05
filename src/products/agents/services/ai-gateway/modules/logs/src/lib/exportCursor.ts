import { newerThanCursor, type LogCursor } from './cursor';

// Export pages walk the frozen range oldest first. The cursor also narrows the range itself, so the
// index scan starts at the cursor instead of at `from`.
export let exportCursorMatch = (d: {
  match: Record<string, unknown>;
  from: Date;
  to: Date;
  cursor?: LogCursor;
}) => {
  if (!d.cursor) return d.match;

  let and = (d.match.$and as Record<string, unknown>[] | undefined) ?? [];

  return {
    ...d.match,
    'timing.receivedAt': {
      $gte: d.cursor.receivedAt > d.from ? d.cursor.receivedAt : d.from,
      $lt: d.to
    },
    $and: [...and, newerThanCursor(d.cursor)]
  };
};
