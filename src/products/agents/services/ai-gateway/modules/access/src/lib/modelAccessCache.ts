import { createCachedFunction } from '@lowerdeck/cache';
import { db } from '@mtsrc/ai-gateway-db';
import type { EffectiveModelAccessRef } from '@mtsrc/ai-gateway-spec';
import { env } from '../env';
import {
  compileModelAccessPolicy,
  type CompiledModelAccessPolicy,
  type ModelAccessChainLink
} from './modelAccessEvaluation';

let cacheTtlSeconds = 60 * 60;

// Keyed by revision, so a change never has to evict anything: the next principal names the new
// revision and the old entry expires unused.
export let getCompiledModelAccessPolicy = createCachedFunction<
  { policyId: string; revision: number },
  CompiledModelAccessPolicy | null
>({
  name: 'ai-gateway/model-access-policy',
  redisUrl: env.service.REDIS_URL,
  ttlSeconds: cacheTtlSeconds,
  getHash: i => `${i.policyId}:${i.revision}`,

  provider: async i => {
    let policy = await db.modelAccessPolicy.findUnique({
      where: { id: i.policyId },
      include: {
        rules: {
          select: {
            id: true,
            targetKind: true,
            targetSlug: true,
            effect: true,
            enforced: true
          }
        }
      }
    });
    if (!policy) return null;

    return compileModelAccessPolicy({
      id: policy.id,
      modelDefault: policy.modelDefault,
      providerDefault: policy.providerDefault,
      rules: policy.rules
    });
  }
});

// The principal names each ruleset's policy and revision, closest first.
export let loadModelAccessChain = async (
  refs: EffectiveModelAccessRef[]
): Promise<ModelAccessChainLink[]> => {
  let policies = await Promise.all(refs.map(ref => getCompiledModelAccessPolicy(ref)));

  return refs.flatMap((ref, index) => {
    let policy = policies[index];
    return policy ? [{ ...policy, rulesetId: ref.rulesetId, tier: ref.tier }] : [];
  });
};
