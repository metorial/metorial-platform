import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayTokensCreateOutput = {
  object: 'ai_gateway.token';
  id: string;
  name: string;
  prefix: string;
  secret: string | null;
  consumer: {
    object: 'consumer#preview';
    id: string;
    name: string;
    email: string;
  } | null;
  allowedModels: string[];
  limits: {
    id: string;
    metric: 'requests' | 'tokens' | 'spend_usd';
    amount: number;
    interval: '1m' | '1h' | '1d' | '1mo';
    mode: 'enforce' | 'monitor';
    used: number | null;
    windowStart: Date | null;
    resetsAt: Date | null;
  }[];
  metadata: Record<string, string>;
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
  lastUsedAt: Date | null;
  lastUsedUserAgent: string | null;
  expiresAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
};

export let mapManagementInstanceAiGatewayTokensCreateOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayTokensCreateOutput>(
    [
      'allowed_models',
      ['limits', 0, [2, [1, [['window_start', 1, 4], 'resets_at']]]],
      ['guardrails', 0, [1, ['blocked_terms']]],
      'last_used_at',
      'last_used_user_agent',
      'expires_at',
      'revoked_at',
      'created_at'
    ],
    1
  );

export type ManagementInstanceAiGatewayTokensCreateBody = {
  name: string;
  consumerId?: string | undefined;
  allowedModels?: string[] | undefined;
  limits?:
    | {
        id?: string | undefined;
        metric: 'requests' | 'tokens' | 'spend_usd';
        amount: number;
        interval: '1m' | '1h' | '1d' | '1mo';
        mode: 'enforce' | 'monitor';
      }[]
    | undefined;
  metadata?: Record<string, string> | undefined;
  guardrails?:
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
    | null
    | undefined;
  expiresAt?: Date | undefined;
};

export let mapManagementInstanceAiGatewayTokensCreateBody =
  /* @__PURE__ */ mapObject<ManagementInstanceAiGatewayTokensCreateBody>(
    [
      'consumer_id',
      'allowed_models',
      ['guardrails', 0, [1, ['blocked_terms']]],
      'expires_at'
    ],
    1
  );
