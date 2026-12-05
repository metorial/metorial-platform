import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayGuardrailsTestOutput = {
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

export let mapManagementInstanceAiGatewayGuardrailsTestOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayGuardrailsTestOutput>([
    'redacted_text'
  ]);

export type ManagementInstanceAiGatewayGuardrailsTestBody = {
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

export let mapManagementInstanceAiGatewayGuardrailsTestBody =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayGuardrailsTestBody>([
    ['policy', 0, [1, ['blocked_terms']]]
  ]);
