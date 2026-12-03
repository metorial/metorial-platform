import { createCachedFunction } from '@lowerdeck/cache';
import { db } from '@mtsrc/ai-gateway-db';
import type { GatewayPrincipal, GatewayTokenKind } from '@mtsrc/ai-gateway-spec';
import { env } from '../env';
import { isTokenScopeArchived, principalInclude, tokenPrincipal } from './buildPrincipal';

let cacheTtlSeconds = 300;
let negativeCacheTtlSeconds = 30;

export type CachedGatewayToken = {
  id: string;
  kind: GatewayTokenKind;
  secretHash: string;

  expiresAt: Date | null;
  revokedAt: Date | null;

  principal: GatewayPrincipal;
  groupIds: string[];
};

export let organizationCacheTag = (organizationId: string) => `organization:${organizationId}`;

export let instanceCacheTag = (instanceId: string) => `instance:${instanceId}`;

export let consumerCacheTag = (d: { instanceId: string; consumerRef: string }) =>
  `consumer:${d.instanceId}:${d.consumerRef}`;

export let rulesetCacheTag = (rulesetId: string) => `ruleset:${rulesetId}`;

export let consumerGroupCacheTag = (groupId: string) => `consumer-group:${groupId}`;

export let getCachedGatewayToken = createCachedFunction<
  { prefix: string },
  CachedGatewayToken | null
>({
  name: 'ai-gateway/gateway-token',
  redisUrl: env.service.REDIS_URL,
  ttlSeconds: cacheTtlSeconds,
  getHash: i => i.prefix,
  getTags: o =>
    o
      ? [
          organizationCacheTag(o.principal.organization.id),
          instanceCacheTag(o.principal.instance.id),
          ...(o.principal.consumer
            ? [
                consumerCacheTag({
                  instanceId: o.principal.instance.id,
                  consumerRef: o.principal.consumer.ref
                })
              ]
            : []),
          ...o.principal.rules.rulesets.map(ruleset => rulesetCacheTag(ruleset.id)),
          ...(o.groupIds ?? []).map(consumerGroupCacheTag)
        ]
      : [],

  provider: async (i, { setTTL }) => {
    let gatewayToken = await db.gatewayToken.findUnique({
      where: { prefix: i.prefix },
      include: principalInclude
    });
    if (!gatewayToken || isTokenScopeArchived(gatewayToken)) {
      setTTL(negativeCacheTtlSeconds);
      return null;
    }

    return {
      id: gatewayToken.id,
      kind: gatewayToken.kind,
      secretHash: gatewayToken.secretHash,

      expiresAt: gatewayToken.expiresAt,
      revokedAt: gatewayToken.revokedAt,

      principal: tokenPrincipal(gatewayToken),
      groupIds: (gatewayToken.consumer?.groupMemberships ?? []).map(
        membership => membership.group.id
      )
    };
  }
});

export let clearCachedTokenScope = async (d: {
  organizationId?: string;
  instanceIds?: string[];
}) => {
  if (d.organizationId) {
    await getCachedGatewayToken.clearByTagAndWait(organizationCacheTag(d.organizationId));
  }

  for (let instanceId of d.instanceIds ?? []) {
    await getCachedGatewayToken.clearByTagAndWait(instanceCacheTag(instanceId));
  }
};
