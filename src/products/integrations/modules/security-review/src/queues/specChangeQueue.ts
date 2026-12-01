import { createQueue } from '@lowerdeck/queue';
import {
  isAutoGenerationEnabled,
  securityReviewRedisUrl
} from '@metorial-subspace/module-security-review-request';

export let SPEC_CHANGE_SCANNER_NAME = 'sub/srev/scan/spec-change';
export let SPEC_CHANGE_PAGE_DELAY_MS = 20_000;

type SpecChangeScan = {
  kind: 'incremental' | 'backfill';
  since: string;
  until: string;
  cursor?: string;
  paused?: true;
};

export let specChangeScanQueue = createQueue<SpecChangeScan>({
  name: `${SPEC_CHANGE_SCANNER_NAME}/page`,
  redisUrl: securityReviewRedisUrl,
  globalConcurrency: 1,
  workerOpts: { concurrency: 1, limiter: { max: 1, duration: SPEC_CHANGE_PAGE_DELAY_MS } }
});

export let enqueueSecurityReviewSpecChangeBackfill = async (range: {
  since: Date;
  until: Date;
}) => {
  if (!isAutoGenerationEnabled()) {
    throw new Error('Automatic provider security review generation is disabled');
  }
  if (!(range.since < range.until && range.until <= new Date())) {
    throw new Error(
      'The backfill requires a valid start date and an end date at or before now'
    );
  }

  let since = range.since.toISOString();
  let until = range.until.toISOString();

  await specChangeScanQueue.add(
    { kind: 'backfill', since, until },
    { deduplication: { id: `backfill/${since}/${until}` } }
  );
};
