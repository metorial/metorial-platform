import type { Instance } from '@metorial/db';
import { rateLimitExceededError, rateLimitService } from '@metorial/module-rate-limit';

let MICRODOLLARS_PER_DOLLAR = 1_000_000;

export let checkAgentSpend = async (d: { instance: Pick<Instance, 'oid'> }) =>
  await rateLimitService.check({
    instance: d.instance,
    usages: [{ key: 'agents.spend', amount: 1 }]
  });

export let assertAgentSpendAvailable = async (d: { instance: Pick<Instance, 'oid'> }) => {
  let result = await checkAgentSpend(d);
  if (!result.allowed) throw rateLimitExceededError(result);
};

export let recordAgentSpend = async (d: {
  instance: Pick<Instance, 'oid'>;
  costUsd: number | undefined;
}) => {
  if (!d.costUsd || !Number.isFinite(d.costUsd) || d.costUsd <= 0) return;

  await rateLimitService.debit({
    instance: d.instance,
    usages: [{ key: 'agents.spend', amount: Math.ceil(d.costUsd * MICRODOLLARS_PER_DOLLAR) }]
  });
};

export let spendLimitReachedMessage =
  'The daily or monthly usage limit for the Metorial Agent has been reached. It will be available again once your allowance refills.';
