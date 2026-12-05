import { createBackfill } from '@lowerdeck/backfill';
import { db } from '@metorial-subspace/db';
import { providerAuthConfigProfileService } from '@metorial-subspace/module-provider-internal';
import { getBackend } from '@metorial-subspace/provider';
import { env } from '../../env';

let pendingProfileWhere = { profileStatus: null };

// Starts on the first worker boot after deploy. Backends that predate profiles throw, so the
// attempts cover roughly an hour of capped backoff while mcp-runtime and the Slates hub roll out.
// Rows still unanswered after that stay unbackfilled; bump the key version to rerun.
export let providerAuthConfigProfileBackfill = createBackfill({
  db,
  key: 'sub/auth/profile/v1',
  redisUrl: env.service.REDIS_URL,
  start: 'auto',
  maxAttempts: 15,
  item: { concurrency: 5, limiter: { max: 10, duration: 1000 } },
  scan: async ({ cursor, take }) => ({
    items: await db.providerAuthConfig.findMany({
      where: {
        ...pendingProfileWhere,
        id: cursor ? { gt: cursor } : undefined
      },
      orderBy: { id: 'asc' },
      take,
      select: { id: true }
    })
  }),
  count: () => db.providerAuthConfig.count({ where: pendingProfileWhere }),
  process: async item => {
    let authConfig = await db.providerAuthConfig.findUnique({
      where: { id: item.id },
      include: { tenant: true, currentVersion: true }
    });
    if (!authConfig?.currentVersion || authConfig.profileStatus) return 'skipped';

    let observedAt = new Date();
    let backend = await getBackend({ entity: { backendOid: authConfig.backendOid } });
    let { profiles } = await backend.auth.getManyProviderAuthConfigProfiles({
      tenant: authConfig.tenant,
      authConfigs: [{ authConfig, authConfigVersion: authConfig.currentVersion }]
    });

    let profile = profiles.get(authConfig.id);
    if (!profile) return 'skipped';

    await providerAuthConfigProfileService.applyProfile({ authConfig, profile, observedAt });

    return 'processed';
  }
});
