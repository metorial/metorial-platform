# @lowerdeck/backfill

Run-to-completion backfills on top of queues and the database. A backfill scans a table in
cursor pages, fans each item out to a queue, counts outcomes in a `Backfill` row, and stops for
good once everything is processed.

```ts
export let backing = createBackfill({
  db, // needs the Backfill and BackfillFailure models
  key: 'magic/backing/v1', // bump the version to run again
  redisUrl: env.service.REDIS_URL,
  scan: async ({ cursor, take }) => ({
    items: await db.magicMcpServer.findMany({
      where: { ...pending, id: cursor ? { gt: cursor } : undefined },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    })
  }),
  process: async ({ id }) => {
    // must be idempotent
    return 'processed'; // or 'skipped'
  },
  remaining: () => db.magicMcpServer.count({ where: pending })
});

// register backing.processor in the module's queue processor; add
// createBackfillWatchdog({ name, redisUrl, backfills: [backing] }) once per module.
```

- `start: 'auto'` (default) starts when a worker boots and finds no row; `'manual'` waits for `start()`.
- `remaining` verifies completion. After the counters finish, it must read 0 (ignoring permanently
  failed items), optionally for `settleMs` (default 1h, covers old pods during a rollout), or the
  scan runs again (up to `maxPasses`).
- Items that fail every retry are stored in `BackfillFailure`; `retryFailed()` re-queues them.
- Controls: `state()`, `pause()`, `resume()`, `cancel()`, `retryFailed()`, `listFailures()`,
  and `createBackfillAdmin(db)` for processes without workers (the admin API): it records
  start/resume/retry requests on the row and the watchdog carries them out.
