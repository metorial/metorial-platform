import { mapObject } from '@metorial/util-resource-mapper/compact';

export type AiGatewayTokensUpdateOutput = {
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

export let mapAiGatewayTokensUpdateOutput =
  /* @__PURE__ */ mapObject<AiGatewayTokensUpdateOutput>(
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

export type AiGatewayTokensUpdateBody = {
  name?: string | undefined;
  metadata?: Record<string, string> | undefined;
  expiresAt?: Date | null | undefined;
};

export let mapAiGatewayTokensUpdateBody =
  /* @__PURE__ */ mapObject<AiGatewayTokensUpdateBody>(['expires_at'], 1);
