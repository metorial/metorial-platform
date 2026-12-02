import { badRequestError, forbiddenError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import { Fabric } from '@metorial/fabric';
import {
  assertDeliveryUrlAllowed,
  DeliveryUrlNotAllowedError
} from '@metorial/module-event-delivery';
import { toAuditLogDrain } from '../lib/audit';
import type { AiGateway, AiGatewayInput, AiGatewayLogDrain } from '../lib/client';
import { createGatewayPaginator } from '../lib/paginator';
import type { ScopedInstance } from '../lib/scope';
import { aiGatewayConsumerService } from './aiGatewayConsumer';
import { aiGatewayTenantService } from './aiGatewayTenant';

type LogDrainProvider = AiGatewayLogDrain['provider'];
type LogDrainStatus = AiGatewayLogDrain['status'];
type LogDrainFilter = AiGatewayLogDrain['filter'];

type CreateInput = AiGatewayInput<AiGateway['logDrain']['create']>;
type UpdateInput = Omit<AiGatewayInput<AiGateway['logDrain']['update']>, 'logDrainId'>;

let urlFields: Record<LogDrainProvider, string[]> = {
  webhook: ['url'],
  otlp: ['endpoint'],
  datadog: [],
  splunk: ['url'],
  s3: ['endpoint']
};

// The drain service checks again at delivery time, because DNS can change after setup.
let assertDrainUrlsAllowed = (provider: LogDrainProvider, config: Record<string, any>) => {
  for (let field of urlFields[provider]) {
    let url = config[field];
    if (typeof url != 'string') continue;

    try {
      assertDeliveryUrlAllowed(url);
    } catch (error) {
      let reason = error instanceof DeliveryUrlNotAllowedError ? error.message : 'Invalid URL';

      throw new ServiceError(
        badRequestError({
          message: `config.${field} is not allowed. ${reason}.`,
          description:
            'Log drains must point at a publicly reachable http(s) URL. Private, loopback, link-local and internal addresses are rejected.'
        })
      );
    }
  }
};

let assertCanSendContent = (canReadInferenceLogs: boolean) => {
  if (canReadInferenceLogs) return;

  throw new ServiceError(
    forbiddenError({
      message:
        'Sending prompts and completions to a log drain requires access to inference logs.'
    })
  );
};

class AiGatewayLogDrainServiceImpl {
  list(d: {
    instance: ScopedInstance;
    ids?: string[];
    providers?: LogDrainProvider[];
    statuses?: LogDrainStatus[];
  }) {
    return createGatewayPaginator(async page => {
      let { gateway, scope } = await aiGatewayTenantService.ensure(d);

      return await gateway.logDrain.list({
        ...scope,
        ids: d.ids,
        providers: d.providers,
        statuses: d.statuses,
        ...page
      });
    });
  }

  async get(d: { instance: ScopedInstance; logDrainId: string }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    return await gateway.logDrain.get({ ...scope, logDrainId: d.logDrainId });
  }

  async create(d: {
    instance: ScopedInstance;
    auditScope: AuditScope;
    canReadInferenceLogs: boolean;
    input: CreateInput;
  }) {
    if (d.input.includeContent) assertCanSendContent(d.canReadInferenceLogs);
    assertDrainUrlsAllowed(d.input.provider, d.input.config);
    let filter = await this.validateFilter(d.instance, d.input.filter);

    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let logDrain = await gateway.logDrain.create({ ...d.input, filter, ...scope });

    await Fabric.fire('ai_gateway.log_drain.created:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      logDrain: toAuditLogDrain(logDrain)
    });

    return logDrain;
  }

  async update(d: {
    instance: ScopedInstance;
    logDrain: AiGatewayLogDrain;
    auditScope: AuditScope;
    canReadInferenceLogs: boolean;
    input: UpdateInput;
  }) {
    if (d.input.includeContent && !d.logDrain.includeContent) {
      assertCanSendContent(d.canReadInferenceLogs);
    }
    if (d.input.config) assertDrainUrlsAllowed(d.logDrain.provider, d.input.config);
    let filter = await this.validateFilter(d.instance, d.input.filter);

    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let logDrain = await gateway.logDrain.update({
      ...d.input,
      filter,
      ...scope,
      logDrainId: d.logDrain.id
    });

    await Fabric.fire('ai_gateway.log_drain.updated:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      logDrain: toAuditLogDrain(logDrain),
      previousLogDrain: toAuditLogDrain(d.logDrain)
    });

    return logDrain;
  }

  async rotateSecret(d: {
    instance: ScopedInstance;
    logDrain: AiGatewayLogDrain;
    auditScope: AuditScope;
  }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let logDrain = await gateway.logDrain.rotateSecret({
      ...scope,
      logDrainId: d.logDrain.id
    });

    await Fabric.fire('ai_gateway.log_drain.secret_rotated:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      logDrain: toAuditLogDrain(logDrain)
    });

    return logDrain;
  }

  async delete(d: {
    instance: ScopedInstance;
    logDrain: AiGatewayLogDrain;
    auditScope: AuditScope;
  }) {
    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let logDrain = await gateway.logDrain.delete({ ...scope, logDrainId: d.logDrain.id });

    await Fabric.fire('ai_gateway.log_drain.deleted:after', {
      auditScope: d.auditScope,
      instance: d.instance,
      logDrain: toAuditLogDrain(logDrain)
    });

    return logDrain;
  }

  // Consumer refs are core consumer ids, so they are checked against the instance here.
  private async validateFilter<T extends Partial<LogDrainFilter> | undefined>(
    instance: ScopedInstance,
    filter: T
  ) {
    if (!filter?.consumerRefs?.length) return filter;

    await Promise.all(
      filter.consumerRefs.map(consumerId =>
        aiGatewayConsumerService.resolveRef({ instance, consumerId })
      )
    );

    return filter;
  }
}

export let aiGatewayLogDrainService = Service.create(
  'aiGatewayLogDrainService',
  () => new AiGatewayLogDrainServiceImpl()
).build();
