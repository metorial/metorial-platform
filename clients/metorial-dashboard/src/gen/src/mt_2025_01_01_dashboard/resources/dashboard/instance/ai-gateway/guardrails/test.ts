import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAiGatewayGuardrailsTestOutput = {
  object: 'ai_gateway.guardrail_test';
  blocked: boolean;
  matches: {
    check: 'pii' | 'secrets' | 'blocked_terms';
    type: string;
    action: 'block' | 'redact' | 'flag';
    start: number;
    end: number;
  }[];
  redactedText: string;
  truncated: boolean;
};

export let mapDashboardInstanceAiGatewayGuardrailsTestOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceAiGatewayGuardrailsTestOutput>([
    'redacted_text'
  ]);

export type DashboardInstanceAiGatewayGuardrailsTestBody = {
  text: string;
  policy?:
    | {
        pii?:
          | {
              input: 'block' | 'redact' | 'flag';
              output?: 'flag' | undefined;
              types?:
                | (
                    | 'email'
                    | 'phone'
                    | 'credit_card'
                    | 'iban'
                    | 'ssn'
                    | 'ip_address'
                  )[]
                | undefined;
            }
          | undefined;
        secrets?:
          | { input: 'block' | 'redact' | 'flag'; output?: 'flag' | undefined }
          | undefined;
        blockedTerms?:
          | {
              input: 'block' | 'flag';
              output?: 'flag' | undefined;
              terms: string[];
            }
          | undefined;
      }
    | undefined;
};

export let mapDashboardInstanceAiGatewayGuardrailsTestBody =
  /* @__PURE__ */ mapObject<DashboardInstanceAiGatewayGuardrailsTestBody>([
    ['policy', 0, [1, ['blocked_terms']]]
  ]);
