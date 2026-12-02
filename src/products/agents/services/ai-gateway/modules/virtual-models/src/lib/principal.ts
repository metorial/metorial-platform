import { notFoundError, ServiceError } from '@lowerdeck/error';
import { db, type Instance, type Organization } from '@mtsrc/ai-gateway-db';
import {
  resolveInstanceSettings,
  toGatewayLimit,
  type GatewayPrincipal
} from '@mtsrc/ai-gateway-spec';

// A principal for checks that run on behalf of the instance rather than a request: tests, replays
// and template suggestions. With a token id it carries that token's restrictions.
export let instancePrincipal = async (d: {
  scope: { organization: Organization; instance: Instance };
  tokenId?: string;
}): Promise<GatewayPrincipal> => {
  let instance = await db.instance.findUniqueOrThrow({
    where: { oid: d.scope.instance.oid },
    include: {
      project: true,
      limits: { where: { scope: 'instance' }, orderBy: { oid: 'asc' } }
    }
  });

  let token = d.tokenId
    ? await db.gatewayToken.findFirst({
        where: { id: d.tokenId, instanceOid: instance.oid, kind: 'standard' },
        include: { consumer: true, limits: { orderBy: { oid: 'asc' } } }
      })
    : null;
  if (d.tokenId && !token) throw new ServiceError(notFoundError('gateway_token'));

  return {
    token: token
      ? {
          id: token.id,
          kind: token.kind,
          consumerRef: token.consumer?.ref ?? null,
          allowedModels: token.allowedModels,
          limits: token.limits.map(toGatewayLimit),
          metadata: token.metadata,
          playground: null
        }
      : {
          id: 'test',
          kind: 'standard',
          consumerRef: null,
          allowedModels: [],
          limits: [],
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
      settings: resolveInstanceSettings(instance.settings),
      limits: instance.limits.map(toGatewayLimit)
    }
  };
};
