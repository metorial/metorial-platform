import type {
  DashboardInstanceAiGatewayConfigGetOutput,
  DashboardInstanceAiGatewayTokensUpdateBody
} from '@metorial/dashboard-sdk';

export let maxBlockedTerms = 500;
export let minTermLength = 2;
export let maxTermLength = 100;
export let maxBlockedTermsBytes = 50 * 1024;

export type GuardrailPolicy = NonNullable<
  DashboardInstanceAiGatewayConfigGetOutput['settings']['guardrails']
>;

export type GuardrailPolicyBody = NonNullable<
  DashboardInstanceAiGatewayTokensUpdateBody['guardrails']
>;

export type GuardrailCheckId = 'pii' | 'secrets' | 'blockedTerms';

export type GuardrailInputAction = 'block' | 'redact' | 'flag';

export type GuardrailCheckAction = 'off' | GuardrailInputAction;

export type PiiType = NonNullable<NonNullable<GuardrailPolicy['pii']>['types']>[number];

export let piiTypes: { id: PiiType; label: string }[] = [
  { id: 'email', label: 'Email' },
  { id: 'phone', label: 'Phone' },
  { id: 'credit_card', label: 'Credit Card' },
  { id: 'iban', label: 'IBAN' },
  { id: 'ssn', label: 'US SSN' },
  { id: 'ip_address', label: 'IP Address' }
];

let allPiiTypes = piiTypes.map(type => type.id);

export let guardrailCheckIds: GuardrailCheckId[] = ['pii', 'secrets', 'blockedTerms'];

export let checkActions: Record<GuardrailCheckId, GuardrailCheckAction[]> = {
  pii: ['off', 'flag', 'redact', 'block'],
  secrets: ['off', 'flag', 'redact', 'block'],
  blockedTerms: ['off', 'flag', 'block']
};

export type GuardrailPolicyDraft = {
  pii: { action: GuardrailCheckAction; flagOutput: boolean; types: PiiType[] };
  secrets: { action: GuardrailCheckAction; flagOutput: boolean };
  blockedTerms: {
    action: Exclude<GuardrailCheckAction, 'redact'>;
    flagOutput: boolean;
    terms: string[];
  };
};

export type StoredPolicy = {
  pii?: {
    input: GuardrailInputAction;
    output?: 'flag' | null;
    types?: PiiType[] | null;
  } | null;
  secrets?: { input: GuardrailInputAction; output?: 'flag' | null } | null;
  blockedTerms?: {
    input: 'block' | 'flag';
    output?: 'flag' | null;
    terms: string[];
  } | null;
} | null;

export let policyToDraft = (policy: StoredPolicy | undefined): GuardrailPolicyDraft => ({
  pii: {
    action: policy?.pii?.input ?? 'off',
    flagOutput: policy?.pii?.output == 'flag',
    types: policy?.pii?.types?.length ? policy.pii.types : [...allPiiTypes]
  },
  secrets: {
    action: policy?.secrets?.input ?? 'off',
    flagOutput: policy?.secrets?.output == 'flag'
  },
  blockedTerms: {
    action: policy?.blockedTerms?.input ?? 'off',
    flagOutput: policy?.blockedTerms?.output == 'flag',
    terms: policy?.blockedTerms?.terms ?? []
  }
});

let byteLength = (value: string) => new TextEncoder().encode(value).length;

export let splitTermInput = (text: string) =>
  text
    .split(/[\n,]/)
    .map(term => term.trim())
    .filter(Boolean);

export let addBlockedTerms = (existing: string[], input: string) => {
  let terms = [...existing];
  let seen = new Set(existing.map(term => term.toLowerCase()));
  let rejected: string[] = [];

  for (let term of splitTermInput(input)) {
    if (term.length < minTermLength || term.length > maxTermLength) {
      rejected.push(term);
      continue;
    }

    let key = term.toLowerCase();
    if (seen.has(key)) continue;

    seen.add(key);
    terms.push(term);
  }

  return { terms, rejected };
};

export let getBlockedTermsErrors = (terms: string[]) => {
  let errors: string[] = [];
  let bytes = terms.reduce((sum, term) => sum + byteLength(term), 0);

  if (!terms.length) errors.push('Add at least one custom term.');
  if (terms.length > maxBlockedTerms) {
    errors.push(`Use at most ${maxBlockedTerms} terms; this list has ${terms.length}.`);
  }
  if (bytes > maxBlockedTermsBytes) errors.push('The terms add up to more than 50 KB.');

  return errors;
};

export let getPolicyDraftErrors = (draft: GuardrailPolicyDraft) => [
  ...(draft.pii.action != 'off' && !draft.pii.types.length
    ? ['Pick at least one personal data type.']
    : []),
  ...(draft.blockedTerms.action != 'off'
    ? getBlockedTermsErrors(draft.blockedTerms.terms)
    : [])
];

export let isPolicyDraftEmpty = (draft: GuardrailPolicyDraft) =>
  guardrailCheckIds.every(id => draft[id].action == 'off');

let output = (flagOutput: boolean) => (flagOutput ? { output: 'flag' as const } : {});

export let draftToPolicy = (draft: GuardrailPolicyDraft): GuardrailPolicyBody | null => {
  if (isPolicyDraftEmpty(draft)) return null;

  let policy: GuardrailPolicyBody = {};

  if (draft.pii.action != 'off') {
    let allTypes = allPiiTypes.every(type => draft.pii.types.includes(type));
    policy.pii = {
      input: draft.pii.action,
      ...output(draft.pii.flagOutput),
      ...(allTypes
        ? {}
        : { types: allPiiTypes.filter(type => draft.pii.types.includes(type)) })
    };
  }

  if (draft.secrets.action != 'off') {
    policy.secrets = { input: draft.secrets.action, ...output(draft.secrets.flagOutput) };
  }

  if (draft.blockedTerms.action != 'off') {
    policy.blockedTerms = {
      input: draft.blockedTerms.action,
      ...output(draft.blockedTerms.flagOutput),
      terms: draft.blockedTerms.terms
    };
  }

  return policy;
};

export let countPolicyChecks = (policy: StoredPolicy | undefined) =>
  [policy?.pii, policy?.secrets, policy?.blockedTerms].filter(Boolean).length;

export let isCheckDifferent = (
  a: GuardrailPolicyDraft,
  b: GuardrailPolicyDraft,
  id: GuardrailCheckId
) => {
  let left = draftToPolicy({ ...policyToDraft(null), [id]: a[id] } as GuardrailPolicyDraft);
  let right = draftToPolicy({ ...policyToDraft(null), [id]: b[id] } as GuardrailPolicyDraft);

  return JSON.stringify(left?.[id] ?? null) != JSON.stringify(right?.[id] ?? null);
};

export let countChangedChecks = (a: GuardrailPolicyDraft, b: GuardrailPolicyDraft) =>
  guardrailCheckIds.filter(id => isCheckDifferent(a, b, id)).length;
