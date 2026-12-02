import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAiGatewayTokensListOutput = {
  object: 'list';
  items: {
    object: 'ai_gateway.token';
    id: string;
    name: string;
    prefix: string;
    secretRedacted: string;
    secret: string | null;
    consumer: {
      object: 'consumer#preview';
      id: string;
      name: string;
      email: string;
    } | null;
    allowedModels: string[];
    metadata: Record<string, string>;
    guardrails: {
      pii: {
        input: 'block' | 'redact' | 'flag';
        output: 'flag' | null;
        types:
          | (
              'email' | 'phone' | 'credit_card' | 'iban' | 'ssn' | 'ip_address'
            )[]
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
  }[];
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapDashboardInstanceAiGatewayTokensListOutput =
  /* @__PURE__ */ createMapper<DashboardInstanceAiGatewayTokensListOutput>(
    [
      7,
      [
        1,
        [
          'secret_redacted',
          'allowed_models',
          ['guardrails', 0, [1, ['blocked_terms']]],
          'last_used_at',
          'last_used_user_agent',
          'expires_at',
          'revoked_at',
          'created_at'
        ]
      ]
    ],
    1
  );

export type DashboardInstanceAiGatewayTokensListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & {
  id?: string | string[] | undefined;
  consumerId?: string | string[] | undefined;
  hasConsumer?: boolean | undefined;
  status?:
    | 'active'
    | 'expired'
    | 'revoked'
    | ('active' | 'expired' | 'revoked')[]
    | undefined;
  search?: string | undefined;
};

export let mapDashboardInstanceAiGatewayTokensListQuery =
  /* @__PURE__ */ createMapper<DashboardInstanceAiGatewayTokensListQuery>([
    3,
    [[0, [1, ['consumer_id', 'has_consumer']]]]
  ]);
