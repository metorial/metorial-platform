import { createBackfillWatchdog } from '@lowerdeck/backfill';
import { getConfig } from '@metorial/config';
import { reconcileAuthVersionBackfill } from './reconcileAuthVersion';
import { reconcileDefaultPoliciesBackfill } from './reconcileDefaultPolicies';
import { reconcileProjectInstancesBackfill } from './reconcileProjectInstances';

export let organizationBackfillWatchdog = createBackfillWatchdog({
  name: 'org/backfill/watchdog',
  redisUrl: getConfig().redisUrl,
  backfills: [
    reconcileAuthVersionBackfill,
    reconcileDefaultPoliciesBackfill,
    reconcileProjectInstancesBackfill
  ]
});
