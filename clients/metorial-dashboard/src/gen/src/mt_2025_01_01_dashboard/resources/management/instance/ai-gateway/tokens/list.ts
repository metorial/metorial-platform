import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceAiGatewayTokensListOutput = {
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
    metadata: Record<string, string>;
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

export let mapManagementInstanceAiGatewayTokensListOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayTokensListOutput>(
    [
      7,
      [
        1,
        [
          'secret_redacted',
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

export type ManagementInstanceAiGatewayTokensListQuery = {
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

export let mapManagementInstanceAiGatewayTokensListQuery =
  /* @__PURE__ */ createMapper<ManagementInstanceAiGatewayTokensListQuery>([
    3,
    [[0, [1, ['consumer_id', 'has_consumer']]]]
  ]);
