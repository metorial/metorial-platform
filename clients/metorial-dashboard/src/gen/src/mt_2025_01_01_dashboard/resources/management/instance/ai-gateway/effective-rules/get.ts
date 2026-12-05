import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayEffectiveRulesGetOutput = {
  object: 'ai_gateway.effective_rules';
  rulesets: {
    id: string;
    kind: 'global' | 'shared' | 'custom';
    name: string | null;
    tier: 'token' | 'consumer' | 'group' | 'global';
  }[];
  guardrails: {
    pii: {
      input: 'block' | 'redact' | 'flag';
      output: 'flag' | null;
      types:
        | ('email' | 'phone' | 'credit_card' | 'iban' | 'ssn' | 'ip_address')[]
        | null;
    } | null;
    secrets: {
      input: 'block' | 'redact' | 'flag';
      output: 'flag' | null;
    } | null;
    blockedTerms: {
      input: 'block' | 'flag';
      output: 'flag' | null;
      terms: string[];
    } | null;
  } | null;
  responseCache: {
    enabled: boolean;
    ttlSeconds: number;
    scope: 'token' | 'instance';
  };
  promptCaching: {
    mode: 'off' | 'auto';
    affinity: 'instance' | 'token' | 'off';
  };
  data: { zdrRequired: boolean; contentLogging: boolean };
  limits: {
    id: string;
    rulesetId: string;
    scope: 'token' | 'consumer' | 'instance' | 'assignment';
    metric: 'requests' | 'tokens' | 'spend_usd';
    amount: number;
    interval: '1m' | '1h' | '1d' | '1mo';
    mode: 'enforce' | 'monitor';
  }[];
  sources: { rule: string; rulesets: { id: string; enforced: boolean }[] }[];
};

export let mapManagementInstanceAiGatewayEffectiveRulesGetOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayEffectiveRulesGetOutput>(
    [
      ['guardrails', 0, [1, ['blocked_terms']]],
      ['response_cache', 1, [1, ['ttl_seconds']]],
      'prompt_caching',
      ['data', 0, [1, ['zdr_required', 'content_logging']]],
      ['limits', 0, [2, [1, ['ruleset_id']]]]
    ]
  );

export type ManagementInstanceAiGatewayEffectiveRulesGetQuery = {
  subjectKind: 'instance' | 'token' | 'consumer';
  subjectId?: string | undefined;
};

export let mapManagementInstanceAiGatewayEffectiveRulesGetQuery =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayEffectiveRulesGetQuery>([
    'subject_kind',
    'subject_id'
  ]);
