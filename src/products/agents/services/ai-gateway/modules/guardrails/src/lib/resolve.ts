import { isGuardrailPolicyEmpty } from '@mtsrc/ai-gateway-guardrails';
import type { GuardrailPolicy, ResolvedGuardrailPolicy } from '@mtsrc/ai-gateway-spec';
import { createHash } from 'node:crypto';

// A token's own policy replaces the instance policy as a whole; `null` on the token means "use the
// instance policy", while an empty policy on the token turns guardrails off for it.
export let resolveGuardrailPolicy = (d: {
  token: GuardrailPolicy | null;
  instance: GuardrailPolicy | null;
}): ResolvedGuardrailPolicy | null => {
  let policy = d.token ?? d.instance;
  if (!policy || isGuardrailPolicyEmpty(policy)) return null;

  return {
    key: createHash('sha256').update(JSON.stringify(policy)).digest('base64url'),
    policy
  };
};
