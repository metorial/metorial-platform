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

export type PiiType = NonNullable<NonNullable<GuardrailPolicy['pii']>['types']>[number];

export let piiTypes: { id: PiiType; label: string }[] = [
  { id: 'email', label: 'Email' },
  { id: 'phone', label: 'Phone' },
  { id: 'credit_card', label: 'Credit Card' },
  { id: 'iban', label: 'IBAN' },
  { id: 'ssn', label: 'SSN' },
  { id: 'ip_address', label: 'IP Address' }
];

export type GuardrailPolicyDraft = {
  pii: {
    enabled: boolean;
    input: GuardrailInputAction;
    flagOutput: boolean;
    types: PiiType[];
  };
  secrets: { enabled: boolean; input: GuardrailInputAction; flagOutput: boolean };
  blockedTerms: {
    enabled: boolean;
    input: Exclude<GuardrailInputAction, 'redact'>;
    flagOutput: boolean;
    terms: string;
  };
};

type StoredPolicy = {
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
};

export let policyToDraft = (
  policy: StoredPolicy | null | undefined
): GuardrailPolicyDraft => ({
  pii: {
    enabled: !!policy?.pii,
    input: policy?.pii?.input ?? 'redact',
    flagOutput: policy?.pii?.output == 'flag',
    types: policy?.pii?.types ?? []
  },
  secrets: {
    enabled: !!policy?.secrets,
    input: policy?.secrets?.input ?? 'block',
    flagOutput: policy?.secrets?.output == 'flag'
  },
  blockedTerms: {
    enabled: !!policy?.blockedTerms,
    input: policy?.blockedTerms?.input ?? 'block',
    flagOutput: policy?.blockedTerms?.output == 'flag',
    terms: (policy?.blockedTerms?.terms ?? []).join('\n')
  }
});

export let parseBlockedTerms = (text: string) => {
  let seen = new Set<string>();
  let terms: string[] = [];

  for (let line of text.split('\n')) {
    let term = line.trim();
    let key = term.toLowerCase();
    if (!term || seen.has(key)) continue;

    seen.add(key);
    terms.push(term);
  }

  return terms;
};

let byteLength = (value: string) => new TextEncoder().encode(value).length;

export let getBlockedTermsStats = (text: string) => {
  let terms = parseBlockedTerms(text);
  let bytes = terms.reduce((sum, term) => sum + byteLength(term), 0);

  return { terms, count: terms.length, bytes };
};

export let getBlockedTermsErrors = (text: string) => {
  let { terms, count, bytes } = getBlockedTermsStats(text);
  let errors: string[] = [];

  let tooShort = terms.filter(term => term.length < minTermLength);
  let tooLong = terms.filter(term => term.length > maxTermLength);

  if (!count) errors.push('Add at least one term.');
  if (tooShort.length) {
    errors.push(
      `Terms need at least ${minTermLength} characters: ${tooShort.slice(0, 5).join(', ')}.`
    );
  }
  if (tooLong.length) {
    errors.push(
      `${tooLong.length == 1 ? '1 term is' : `${tooLong.length} terms are`} longer than ${maxTermLength} characters.`
    );
  }
  if (count > maxBlockedTerms) {
    errors.push(`Use at most ${maxBlockedTerms} terms; this list has ${count}.`);
  }
  if (bytes > maxBlockedTermsBytes) errors.push('The terms add up to more than 50 KB.');

  return errors;
};

export let getPolicyDraftErrors = (draft: GuardrailPolicyDraft) =>
  draft.blockedTerms.enabled ? getBlockedTermsErrors(draft.blockedTerms.terms) : [];

export let isPolicyDraftEmpty = (draft: GuardrailPolicyDraft) =>
  !draft.pii.enabled && !draft.secrets.enabled && !draft.blockedTerms.enabled;

let output = (flagOutput: boolean) => (flagOutput ? { output: 'flag' as const } : {});

export let draftToPolicy = (draft: GuardrailPolicyDraft): GuardrailPolicyBody | null => {
  if (isPolicyDraftEmpty(draft)) return null;

  let policy: GuardrailPolicyBody = {};

  if (draft.pii.enabled) {
    policy.pii = {
      input: draft.pii.input,
      ...output(draft.pii.flagOutput),
      ...(draft.pii.types.length ? { types: draft.pii.types } : {})
    };
  }

  if (draft.secrets.enabled) {
    policy.secrets = { input: draft.secrets.input, ...output(draft.secrets.flagOutput) };
  }

  if (draft.blockedTerms.enabled) {
    policy.blockedTerms = {
      input: draft.blockedTerms.input,
      ...output(draft.blockedTerms.flagOutput),
      terms: parseBlockedTerms(draft.blockedTerms.terms)
    };
  }

  return policy;
};

export let countPolicyChecks = (policy: StoredPolicy | null | undefined) =>
  [policy?.pii, policy?.secrets, policy?.blockedTerms].filter(Boolean).length;
