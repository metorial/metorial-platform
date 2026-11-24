import { notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import { Fabric } from '@metorial/fabric';
import { toAuditToken } from '../lib/audit';
import type { AiGateway, AiGatewayInput, AiGatewayToken } from '../lib/client';
import { withOptionalLimitIds, type AiGatewayLimitInput } from '../lib/limits';
import { createGatewayPaginator } from '../lib/paginator';
import type { ScopedInstance } from '../lib/scope';
import { aiGatewayConsumerService } from './aiGatewayConsumer';
import { aiGatewayGuardrailService } from './aiGatewayGuardrail';
import { aiGatewayTenantService } from './aiGatewayTenant';

export type AiGatewayTokenStatus = NonNullable<
  AiGatewayInput<AiGateway['gatewayToken']['list']>['statuses']
>[number];

export type AiGatewayTokenPreview = Pick<AiGatewayToken, 'id' | 'name' | 'prefix'>;

export class AiGatewayTokenLookup {
  constructor(private readonly gatewayTokens: Map<string, AiGatewayTokenPreview>) {}

  get(id: string | null | undefined) {
    return (id ? this.gatewayTokens.get(id) : undefined) ?? null;
  }
}

class AiGatewayTokenServiceImpl {
  list(d: {
    instance: ScopedInstance;
    consumerRef?: string;
    statuses?: AiGatewayTokenStatus[];
    search?: string;
  }) {
    return createGatewayPaginator(async page => {
      let { gateway, scope } = await aiGatewayTenantService.ensure(d);

      return await gateway.gatewayToken.list({
        ...scope,
        consumerRef: d.consumerRef,
        statuses: d.statuses,
        search: d.search,
        ...page
      });
    });
  }

  async findForIds(d: { instance: ScopedInstance; ids: (string | null | undefined)[] }) {
    let ids = [...new Set(d.ids.filter((id): id is string => !!id))];
    if (!ids.length) return new AiGatewayTokenLookup(new Map());

    let { gateway, scope } = await aiGatewayTenantService.ensure(d);
    let { items } = await gateway.gatewayToken.getMany({ ...scope, gatewayTokenIds: ids });

    return new AiGatewayTokenLookup(
      new Map(items.map(gatewayToken => [gatewayToken.id, gatewayToken]))
    );
  }

  async get(d: { instance: ScopedInstance; gatewayTokenId: string }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let gatewayToken = await gateway.gatewayToken.get({
      organizationId: scope.organizationId,
      gatewayTokenId: d.gatewayTokenId
    });
    if (gatewayToken.instance.ref != d.instance.id) {
      throw new ServiceError(notFoundError('ai_gateway_token', d.gatewayTokenId));
    }

    return gatewayToken;
  }

  async create(d: {
    instance: ScopedInstance;
    auditScope: AuditScope;
    input: Omit<
      AiGatewayInput<AiGateway['gatewayToken']['create']>,
      'limits' | 'consumerRef'
    > & {
      consumerId?: string;
      limits?: AiGatewayLimitInput[];
    };
  }) {
    await aiGatewayGuardrailService.assertAvailableFor({
      instance: d.instance,
      policy: d.input.guardrails
    });

    let { consumerId, ...input } = d.input;
    let consumer = consumerId
      ? await aiGatewayConsumerService.ensure({ instance: d.instance, consumerId })
      : undefined;

    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let gatewayToken = await gateway.gatewayToken.create({
      ...input,
      ...scope,
      consumerRef: consumer?.id,
      limits: withOptionalLimitIds(input.limits)
    });

    await Fabric.fire('ai_gateway.token.created:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      token: toAuditToken(gatewayToken)
    });

    return gatewayToken;
  }

  async update(d: {
    instance: ScopedInstance;
    gatewayToken: AiGatewayToken;
    auditScope: AuditScope;
    input: Omit<
      AiGatewayInput<AiGateway['gatewayToken']['update']>,
      'gatewayTokenId' | 'limits'
    > & { limits?: AiGatewayLimitInput[] };
  }) {
    await aiGatewayGuardrailService.assertAvailableFor({
      instance: d.instance,
      policy: d.input.guardrails
    });

    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let gatewayToken = await gateway.gatewayToken.update({
      ...d.input,
      organizationId: scope.organizationId,
      gatewayTokenId: d.gatewayToken.id,
      limits: withOptionalLimitIds(d.input.limits)
    });

    await Fabric.fire('ai_gateway.token.updated:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      token: toAuditToken(gatewayToken),
      previousToken: toAuditToken(d.gatewayToken)
    });

    return gatewayToken;
  }

  async revoke(d: {
    instance: ScopedInstance;
    gatewayToken: AiGatewayToken;
    auditScope: AuditScope;
  }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let gatewayToken = await gateway.gatewayToken.revoke({
      organizationId: scope.organizationId,
      gatewayTokenId: d.gatewayToken.id
    });

    await Fabric.fire('ai_gateway.token.revoked:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      token: toAuditToken(gatewayToken)
    });

    return gatewayToken;
  }
}

export let aiGatewayTokenService = Service.create(
  'aiGatewayTokenService',
  () => new AiGatewayTokenServiceImpl()
).build();
