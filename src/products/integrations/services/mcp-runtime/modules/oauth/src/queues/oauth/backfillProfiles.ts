import type { IQueueProcessor } from '@lowerdeck/queue';
import { combineQueueProcessors, createQueue, pacedDelay } from '@lowerdeck/queue';
import { db, withTransaction } from '@mtsrc/mcp-runtime-db';
import { env } from '@mtsrc/mcp-runtime-env';
import { createEgressContext } from '@mtsrc/mcp-runtime-network';
import { resolveIdTokenIdentity } from '@mtsrc/mcp-runtime-oauth-utils';
import { remoteOAuthConnectionProfileService } from '../../services/oauth/remote/profile';

// Bump to run the backfill again; each run is a single cursor pass.
export let REMOTE_PROFILES_BACKFILL_RUN = 'v1';

let BACKFILL_PAGE_SIZE = 500;

let missingProfileWhere = {
  source: 'oauth' as const,
  idToken: { not: null },
  connectionOid: { not: null },
  connectionProfileOid: null
};

// Completed start jobs are kept, so BullMQ ignores a second start of the same run on later boots.
export let backfillRemoteProfilesStartQueue = createQueue<{ run: string }>({
  name: 'shut/rem-oaprof/backfill/start',
  redisUrl: env.service.REDIS_URL,
  jobOpts: { removeOnComplete: false, removeOnFail: true },
  workerOpts: { concurrency: 1 }
});

export let backfillRemoteProfilesStartQueueProcessor =
  backfillRemoteProfilesStartQueue.process(async data => {
    await backfillRemoteProfilesManyQueue.add(
      { run: data.run },
      { id: `rem-oaprof-${data.run}-scan-start` }
    );
  });

export let backfillRemoteProfilesManyQueue = createQueue<{ run: string; cursor?: string }>({
  name: 'shut/rem-oaprof/backfill/many',
  redisUrl: env.service.REDIS_URL,
  workerOpts: { concurrency: 1 }
});

export let backfillRemoteProfilesManyQueueProcessor = backfillRemoteProfilesManyQueue.process(
  async data => {
    let tokens = await db.remoteOAuthConnectionAuthToken.findMany({
      where: {
        ...missingProfileWhere,
        id: data.cursor ? { gt: data.cursor } : undefined
      },
      orderBy: { id: 'asc' },
      take: BACKFILL_PAGE_SIZE,
      select: { id: true }
    });
    if (!tokens.length) return;

    await backfillRemoteProfilesSingleQueue.addManyWithOps(
      tokens.map(token => ({
        data: { authTokenId: token.id },
        opts: { id: `rem-oaprof-${data.run}-${token.id}` }
      }))
    );

    if (tokens.length < BACKFILL_PAGE_SIZE) return;

    let cursor = tokens[tokens.length - 1]!.id;
    await backfillRemoteProfilesManyQueue.add(
      { run: data.run, cursor },
      {
        ...pacedDelay({ baseMs: 1_000, jitterMs: 4_000 }),
        id: `rem-oaprof-${data.run}-scan-${cursor}`
      }
    );
  }
);

export let backfillRemoteProfilesSingleQueue = createQueue<{ authTokenId: string }>({
  name: 'shut/rem-oaprof/backfill/single',
  redisUrl: env.service.REDIS_URL,
  jobOpts: { attempts: 5 },
  workerOpts: { concurrency: 5, limiter: { max: 10, duration: 1000 } }
});

export let backfillRemoteProfilesSingleQueueProcessor =
  backfillRemoteProfilesSingleQueue.process(async data => {
    let token = await db.remoteOAuthConnectionAuthToken.findUnique({
      where: { id: data.authTokenId },
      include: { config: true, tenant: true }
    });
    if (!token || token.connectionProfileOid || !token.connectionOid || !token.idToken) return;

    // Stored id_tokens are long expired, so their signature is checked as of issuance.
    let identity = await resolveIdTokenIdentity({
      idToken: token.idToken,
      jwksUri: token.config.config?.jwks_uri,
      egress: createEgressContext({ tenant: token.tenant }),
      currentDate: token.createdAt
    });
    if (!identity) return;

    let connectionOid = token.connectionOid;

    await withTransaction(async db => {
      let profile = await remoteOAuthConnectionProfileService.upsertProfile({
        connection: { oid: connectionOid, tenantOid: token.tenantOid },
        identity,
        keepExisting: true
      });

      await db.remoteOAuthConnectionAuthToken.updateMany({
        where: { oid: token.oid, connectionProfileOid: null },
        data: { connectionProfileOid: profile.oid }
      });

      await db.remoteOAuthConnectionSetup.updateMany({
        where: { authTokenOid: token.oid, profileOid: null },
        data: { profileOid: profile.oid }
      });
    });
  });

export let startRemoteProfilesBackfill = async (d: { run?: string } = {}) => {
  let run = d.run ?? REMOTE_PROFILES_BACKFILL_RUN;
  await backfillRemoteProfilesStartQueue.add({ run }, { id: `rem-oaprof-${run}` });
};

export let backfillRemoteProfilesQueueProcessor: IQueueProcessor = {
  start: async () => {
    let running = await combineQueueProcessors([
      backfillRemoteProfilesStartQueueProcessor,
      backfillRemoteProfilesManyQueueProcessor,
      backfillRemoteProfilesSingleQueueProcessor
    ]).start();

    try {
      await startRemoteProfilesBackfill();
    } catch (error) {
      console.error('[BACKFILL shut/rem-oaprof] could not start', error);
    }

    return running;
  }
};
