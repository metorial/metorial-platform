import { v, type ValidationTypeValue } from '@lowerdeck/validation';
import { guardrailActions, type GuardrailAction } from './usage';

export let maxBlockedTerms = 500;
export let maxBlockedTermsBytes = 50_000;

export let guardrailChecks = ['pii', 'secrets', 'blocked_terms'] as const;
export let guardrailDirections = ['input', 'output'] as const;
export let piiTypes = ['email', 'phone', 'credit_card', 'iban', 'ssn', 'ip_address'] as const;

export type GuardrailCheck = (typeof guardrailChecks)[number];
export type GuardrailDirection = (typeof guardrailDirections)[number];
export type PiiType = (typeof piiTypes)[number];

let inputAction = v.enumOf([...guardrailActions]);
let outputAction = v.optional(v.literal('flag'));

export let guardrailPolicySchema = v.object({
  pii: v.optional(
    v.object({
      input: inputAction,
      output: outputAction,
      types: v.optional(v.array(v.enumOf([...piiTypes]), { modifiers: [v.maxLength(10)] }))
    })
  ),
  secrets: v.optional(v.object({ input: inputAction, output: outputAction })),
  blockedTerms: v.optional(
    v.object({
      input: v.enumOf(['block', 'flag']),
      output: outputAction,
      terms: v.array(v.string({ modifiers: [v.minLength(2), v.maxLength(100)] }), {
        modifiers: [v.maxLength(maxBlockedTerms)]
      })
    })
  )
});

export type GuardrailPolicy = ValidationTypeValue<typeof guardrailPolicySchema>;

// The effective policy of a request: the token's policy if it has one, the instance's otherwise.
// `key` identifies the policy content so compiled matchers can be cached per process.
export type ResolvedGuardrailPolicy = { key: string; policy: GuardrailPolicy };

export type GuardrailLogMatch = {
  check: GuardrailCheck;
  type: string;
  direction: GuardrailDirection;
  action: GuardrailAction;
  count: number;
};

export type GuardrailLog = {
  blocked: boolean;
  matches: GuardrailLogMatch[];
  truncated: boolean;
};
