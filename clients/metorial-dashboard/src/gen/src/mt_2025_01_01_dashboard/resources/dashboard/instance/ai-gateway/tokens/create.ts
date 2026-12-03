import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAiGatewayTokensCreateOutput = {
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
};

export let mapDashboardInstanceAiGatewayTokensCreateOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceAiGatewayTokensCreateOutput>(
    [
      'secret_redacted',
      'last_used_at',
      'last_used_user_agent',
      'expires_at',
      'revoked_at',
      'created_at'
    ],
    1
  );

export type DashboardInstanceAiGatewayTokensCreateBody = {
  name: string;
  consumerId?: string | undefined;
  rulesetIds?: string[] | undefined;
  metadata?: Record<string, string> | undefined;
  expiresAt?: Date | undefined;
};

export let mapDashboardInstanceAiGatewayTokensCreateBody =
  /* @__PURE__ */ mapObject<DashboardInstanceAiGatewayTokensCreateBody>(
    ['consumer_id', 'ruleset_ids', 'expires_at'],
    1
  );
