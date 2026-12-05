import {
  maxBlockedTermsBytes,
  piiTypes,
  type GuardrailAction,
  type GuardrailPolicy,
  type PiiType
} from '@mtsrc/ai-gateway-spec';
import { createTermMatcher, normalizeTerm, type TermMatcher } from './terms';

let maxTermStates = maxBlockedTermsBytes + 1;

export type CompiledCheck = { input: GuardrailAction; output: 'flag' | null };

export type CompiledGuardrailPolicy = {
  pii: (CompiledCheck & { types: Set<PiiType> }) | null;
  secrets: CompiledCheck | null;
  blockedTerms: (CompiledCheck & { matcher: TermMatcher }) | null;
};

export class GuardrailPolicyError extends Error {}

let compileCheck = (check: { input: GuardrailAction; output?: 'flag' }): CompiledCheck => ({
  input: check.input,
  output: check.output ?? null
});

export let compileGuardrailPolicy = (policy: GuardrailPolicy): CompiledGuardrailPolicy => ({
  pii: policy.pii
    ? {
        ...compileCheck(policy.pii),
        types: new Set(policy.pii.types?.length ? policy.pii.types : piiTypes)
      }
    : null,
  secrets: policy.secrets ? compileCheck(policy.secrets) : null,
  blockedTerms: policy.blockedTerms?.terms.length
    ? {
        ...compileCheck(policy.blockedTerms),
        matcher: createTermMatcher(policy.blockedTerms.terms)
      }
    : null
});

export let isGuardrailPolicyEmpty = (policy: GuardrailPolicy | null | undefined) =>
  !policy || (!policy.pii && !policy.secrets && !policy.blockedTerms?.terms.length);

// The schema caps term count and length; this adds what it can't express: terms that normalize to
// nothing, the total size, and a compiled automaton of bounded size.
export let validateGuardrailPolicy = (policy: GuardrailPolicy) => {
  let terms = policy.blockedTerms?.terms ?? [];

  for (let term of terms) {
    if (normalizeTerm(term).length < 2) {
      throw new GuardrailPolicyError(
        'Blocked terms must have at least two characters besides whitespace.'
      );
    }
  }

  let bytes = terms.reduce((total, term) => total + Buffer.byteLength(term), 0);
  if (bytes > maxBlockedTermsBytes) {
    throw new GuardrailPolicyError(
      `Blocked terms can take up at most ${maxBlockedTermsBytes} bytes in total.`
    );
  }

  if (terms.length && createTermMatcher(terms).stateCount > maxTermStates) {
    throw new GuardrailPolicyError('The blocked terms are too large to compile.');
  }
};
