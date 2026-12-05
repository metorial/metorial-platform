import { withRepositorySyncWriteLock } from '../../../lib/repositorySyncWriteLock';
import { createQueue } from '@lowerdeck/queue';
import { db } from '../../../db';
import { env } from '../../../env';
import { isRetryableScmProviderError } from '../../../lib/scmProviderError';
import {
  closeRepositorySyncPullRequest,
  createRepositorySyncPullRequest,
  updateRepositorySyncPullRequest
} from '../../../lib/scmRepositorySyncProvider';
import { transitionRepositorySyncState } from '../../../services/repositorySyncState';
import { getSyncSourceScope } from '../../../services/repositorySyncSupersession';
import {
  appendRepositorySyncLog,
  getRepositorySyncRetry,
  recordRepositorySyncRetry,
  logRepositorySyncQueueError,
  logRepositorySyncQueueEvent,
  markRepositorySyncFailed,
  activeTenantFilter
} from './_lib';
import { waitForCiRepositorySyncQueue } from './waitForCi';

let retryBaseDelayMs = 60_000;
let retryMaxDelayMs = 15 * 60_000;
let retryMaxExponent = 10;

export let createPrRepositorySyncQueue = createQueue<{ syncId: string }>({
  name: 'ori/rep-sync/pr',
  workerOpts: { concurrency: 50 },
  redisUrl: env.service.REDIS_URL
});

let syncInclude = {
  repo: {
    include: {
      installation: {
        include: { backend: true }
      }
    }
  }
} as const;

let closeReplacedPullRequests = async (
  sync: { oid: bigint },
  pr: { providerPrId: string; providerPrUrl: string | null }
) => {
  let replaced = await db.scmRepositorySync.findMany({
    where: {
      supersededBySyncOid: sync.oid,
      providerPrId: { not: null },
      NOT: { providerPrId: pr.providerPrId }
    },
    include: syncInclude
  });
  for (let previous of replaced) {
    await closeRepositorySyncPullRequest(previous, {
      comment: pr.providerPrUrl
        ? `Metorial continued this update in ${pr.providerPrUrl}.`
        : 'Metorial continued this update in a new pull request.'
    });
  }
};

export let createPrRepositorySyncQueueProcessor = createPrRepositorySyncQueue.process(
  withRepositorySyncWriteLock(async data => {
    try {
      logRepositorySyncQueueEvent('createPr', 'processing queue item', {
        syncId: data.syncId,
        expectedStatus: 'creating_pr'
      });

      let sync = await db.scmRepositorySync.findFirst({
        where: {
          id: data.syncId,
          status: 'creating_pr',
          tenant: activeTenantFilter
        },
        include: {
          repo: {
            include: {
              installation: {
                include: {
                  backend: true
                }
              }
            }
          }
        }
      });

      if (!sync) {
        logRepositorySyncQueueEvent(
          'createPr',
          'skipped sync because expected status was not present',
          {
            syncId: data.syncId,
            expectedStatus: 'creating_pr'
          }
        );
        return;
      }

      if (sync.nextPollAt && sync.nextPollAt.getTime() > Date.now()) {
        await createPrRepositorySyncQueue.add(
          { syncId: sync.id },
          { delay: sync.nextPollAt.getTime() - Date.now() }
        );
        return;
      }

      let isManifest = sync.sourceType === 'manifest';
      let newer = await db.scmRepositorySync.findFirst({
        where: {
          ...getSyncSourceScope(sync),
          oid: { gt: sync.oid }
        },
        select: { id: true, oid: true }
      });
      if (newer) {
        await transitionRepositorySyncState(sync.id, 'creating_pr', {
          status: 'cancelled',
          completedAt: new Date(),
          errorMessage: 'Superseded by a newer repository sync before pull request creation',
          ...(isManifest && { endReason: 'superseded', supersededBySyncOid: newer.oid })
        });
        return;
      }

      let older = isManifest
        ? []
        : await db.scmRepositorySync.findMany({
            where: {
              ...getSyncSourceScope(sync),
              baseBranch: sync.baseBranch,
              oid: { lt: sync.oid },
              providerPrId: { not: null },
              status: { notIn: ['merged', 'cancelled', 'complete_no_changes'] }
            },
            include: {
              repo: {
                include: {
                  installation: {
                    include: { backend: true }
                  }
                }
              }
            },
            orderBy: { oid: 'desc' }
          });
      for (let previous of older) {
        let outcome = await closeRepositorySyncPullRequest(previous);
        if (outcome === 'merged') {
          await transitionRepositorySyncState(previous.id, previous.status, {
            status: 'merged',
            completedAt: new Date(),
            errorMessage: null
          });
        } else {
          await transitionRepositorySyncState(previous.id, previous.status, {
            status: 'cancelled',
            completedAt: new Date(),
            errorMessage: 'Superseded by a newer Metorial repository sync'
          });
        }
      }

      logRepositorySyncQueueEvent('createPr', 'creating provider pull request', {
        syncId: sync.id,
        repoId: sync.repo.id,
        provider: sync.repo.provider,
        owner: sync.repo.externalOwner,
        repo: sync.repo.externalName,
        baseBranch: sync.baseBranch,
        branchName: sync.branchName,
        enableAutoMerge: sync.enableAutoMerge
      });

      let pr: { providerPrId: string; providerPrUrl: string | null };
      if (isManifest && sync.providerPrId) {
        await appendRepositorySyncLog(sync.id, 'Updating the open pull request.');
        await updateRepositorySyncPullRequest(sync);
        pr = { providerPrId: sync.providerPrId, providerPrUrl: sync.providerPrUrl };
      } else {
        await appendRepositorySyncLog(sync.id, 'Creating a pull request.');
        pr = await createRepositorySyncPullRequest(sync);
        if (isManifest) await closeReplacedPullRequests(sync, pr);
      }
      if (sync.errorMessage)
        await appendRepositorySyncLog(sync.id, 'Repository sync resumed.');
      await appendRepositorySyncLog(sync.id, 'Pull request is ready.');
      logRepositorySyncQueueEvent('createPr', 'provider pull request is ready', {
        syncId: sync.id,
        repoId: sync.repo.id,
        providerPrId: pr.providerPrId,
        providerPrUrl: pr.providerPrUrl
      });

      if (!sync.enableAutoMerge) {
        let updated = await transitionRepositorySyncState(sync.id, 'creating_pr', {
          status: 'waiting_for_review',
          providerPrId: pr.providerPrId,
          providerPrUrl: pr.providerPrUrl,
          nextPollAt: null,
          attemptCount: 0,
          errorMessage: null,
          errorCode: null
        });
        if (!updated) return;
        await appendRepositorySyncLog(
          sync.id,
          'Repository update is ready for manual review.'
        );
        logRepositorySyncQueueEvent('createPr', 'completed sync without auto merge', {
          syncId: sync.id,
          providerPrId: pr.providerPrId
        });
        return;
      }

      let updated = await transitionRepositorySyncState(sync.id, 'creating_pr', {
        status: 'waiting_for_ci',
        providerPrId: pr.providerPrId,
        providerPrUrl: pr.providerPrUrl,
        nextPollAt: null,
        attemptCount: 0,
        errorMessage: null,
        errorCode: null
      });
      if (!updated) return;
      await appendRepositorySyncLog(sync.id, 'Waiting for checks to pass.');
      logRepositorySyncQueueEvent('createPr', 'transitioned sync to waiting_for_ci', {
        syncId: sync.id,
        providerPrId: pr.providerPrId
      });

      await waitForCiRepositorySyncQueue.add({ syncId: data.syncId });
      logRepositorySyncQueueEvent('createPr', 'enqueued wait for CI stage', {
        syncId: sync.id
      });
    } catch (e) {
      logRepositorySyncQueueError('createPr', 'failed while processing queue item', e, {
        syncId: data.syncId
      });
      let current = await db.scmRepositorySync.findUnique({
        where: { id: data.syncId },
        include: { repo: true }
      });
      if (current?.status === 'creating_pr' && isRetryableScmProviderError(e)) {
        let retry = getRepositorySyncRetry(e, 'createPr');
        let delay = Math.min(
          retryBaseDelayMs * 2 ** Math.min(current.attemptCount, retryMaxExponent),
          retryMaxDelayMs
        );
        let updated = await transitionRepositorySyncState(current.id, 'creating_pr', {
          errorMessage: retry.message,
          errorCode: retry.code,
          attemptCount: { increment: 1 },
          nextPollAt: new Date(Date.now() + delay)
        });
        if (!updated) return;

        await recordRepositorySyncRetry({
          sync: current,
          stage: 'createPr',
          error: e,
          delayMs: delay,
          retry
        });
        await createPrRepositorySyncQueue.add(
          { syncId: current.id },
          { delay, id: `${current.id}:pr-retry:${current.attemptCount + 1}` }
        );
        return;
      }
      await markRepositorySyncFailed(data.syncId, e);
    }
  })
);
