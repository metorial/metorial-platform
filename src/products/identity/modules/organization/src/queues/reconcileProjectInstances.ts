import { createBackfill } from '@lowerdeck/backfill';
import { getConfig } from '@metorial/config';
import { db } from '@metorial/db';
import { QueueRetryError } from '@metorial/queue';
import { instanceService } from '../services';

let pendingWhere = { status: 'active', hasBeenReconciled2: false } as const;

export let reconcileProjectInstancesBackfill = createBackfill({
  db,
  key: 'org/instances/slug/v1',
  redisUrl: getConfig().redisUrl,
  start: 'manual',

  scan: async ({ cursor, take }) => ({
    items: await db.instance.findMany({
      where: { ...pendingWhere, id: cursor ? { gt: cursor } : undefined },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    })
  }),

  remaining: () => db.instance.count({ where: pendingWhere }),

  item: { concurrency: 5, limiter: { max: 10, duration: 1000 } },

  process: async item => {
    let instance = await db.instance.findUnique({
      where: { id: item.id },
      include: { project: true, organization: true }
    });
    if (!instance) throw new QueueRetryError();

    if (instance.oldSlug) return 'skipped';

    let slug = await instanceService.generateInstanceSlug({
      organization: instance.organization,
      project: instance.project,
      input: instance
    });

    await db.instance.updateMany({
      where: { id: item.id, oldSlug: null, hasBeenReconciled2: false },
      data: {
        hasBeenReconciled2: true,
        slug,
        oldSlug: instance.slug,
        previousSlugs: { push: instance.slug }
      }
    });
  }
});

export let startProjectInstanceReconciliation = () =>
  reconcileProjectInstancesBackfill.start();

export let reconcileProjectInstancesProcessors = reconcileProjectInstancesBackfill.processor;
