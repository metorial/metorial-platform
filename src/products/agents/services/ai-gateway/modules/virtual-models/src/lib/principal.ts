import { notFoundError, ServiceError } from '@lowerdeck/error';
import { db, type Instance, type Organization } from '@mtsrc/ai-gateway-db';
import {
  effectiveRulesFor,
  globalRulesetInclude,
  principalInclude,
  rulesetReaches,
  tokenPrincipal
} from '@mtsrc/ai-gateway-module-access';
import { resolveInstanceSettings, type GatewayPrincipal } from '@mtsrc/ai-gateway-spec';

let testTokenId = 'test';

// A principal for checks that run on behalf of the instance rather than a request: tests, replays
// and template suggestions. With a token id it carries that token's rules; without one it follows
// the global rules alone.
export let instancePrincipal = async (d: {
  scope: { organization: Organization; instance: Instance };
  tokenId?: string;
}): Promise<GatewayPrincipal> => {
  if (d.tokenId) {
    let token = await db.gatewayToken.findFirst({
      where: { id: d.tokenId, instanceOid: d.scope.instance.oid, kind: 'standard' },
      include: principalInclude
    });
    if (!token) throw new ServiceError(notFoundError('gateway_token'));

    let principal = tokenPrincipal(token);
    return { ...principal, project: { ...principal.project, disabled: null } };
  }

  let instance = await db.instance.findUniqueOrThrow({
    where: { oid: d.scope.instance.oid },
    include: { project: true, rulesets: globalRulesetInclude }
  });

  return {
    token: {
      id: testTokenId,
      kind: 'standard',
      consumerRef: null,
      metadata: {},
      playground: null
    },
    consumer: null,
    organization: { id: d.scope.organization.id, ref: d.scope.organization.ref },
    project: {
      id: instance.project.id,
      ref: instance.project.ref,
      platformLimits: instance.project.platformLimits,
      disabled: null,
      billingRestriction: instance.project.billingRestrictedAt
        ? { reason: instance.project.billingRestrictionReason }
        : null
    },
    instance: {
      id: instance.id,
      ref: instance.ref,
      logRetentionDays: instance.logRetentionDays,
      settings: resolveInstanceSettings(instance.settings)
    },
    rules: effectiveRulesFor({
      instanceId: instance.id,
      tokenId: testTokenId,
      consumerRef: null,
      reaches: rulesetReaches({ globalRuleset: instance.rulesets[0] ?? null })
    })
  };
};
