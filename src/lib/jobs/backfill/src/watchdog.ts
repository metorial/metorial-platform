import { createCron } from '@lowerdeck/cron';
import type { Backfill } from './createBackfill';

// One cron per module that owns backfills. Safe to run on every worker: recovery is
// idempotent and guarded by compare-and-set transitions.
export let createBackfillWatchdog = (d: {
  name: string;
  redisUrl: string;
  backfills: Backfill[];
  cron?: string;
}) =>
  createCron({ name: d.name, redisUrl: d.redisUrl, cron: d.cron ?? '* * * * *' }, async () => {
    for (let backfill of d.backfills) {
      try {
        await backfill.recover();
      } catch (error) {
        console.error(`[BACKFILL ${backfill.key}] recovery failed`, error);
      }
    }
  });
