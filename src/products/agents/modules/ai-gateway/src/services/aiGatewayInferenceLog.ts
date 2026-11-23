import { notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type { LogFilter } from '@mtsrc/ai-gateway-spec';
import { createGatewayLogPaginator } from '../lib/paginator';
import type { ScopedInstance } from '../lib/scope';
import { aiGatewayConsumerService } from './aiGatewayConsumer';
import { aiGatewayTenantService } from './aiGatewayTenant';

export type AiGatewayLogFilter = Omit<LogFilter, 'consumerRefs'> & { consumerIds?: string[] };

class AiGatewayInferenceLogServiceImpl {
  list(d: { instance: ScopedInstance; filter?: AiGatewayLogFilter; requestId?: string }) {
    return createGatewayLogPaginator(async page => {
      let { gateway, scope } = await aiGatewayTenantService.ensure(d);

      let { consumerIds, ...filter } = d.filter ?? {};
      let consumerRefs = await aiGatewayConsumerService.resolveRefs({
        instance: d.instance,
        consumerIds
      });

      return await gateway.inferenceLog.list({
        ...scope,
        filter: { ...filter, consumerRefs },
        requestId: d.requestId,
        ...page
      });
    });
  }

  async get(d: {
    instance: ScopedInstance;
    inferenceLogId: string;
    includeContent?: boolean;
  }) {
    let { gateway, scope, gatewayInstanceId } = await aiGatewayTenantService.ensure(d);

    let log = await gateway.inferenceLog.get({
      organizationId: scope.organizationId,
      inferenceLogId: d.inferenceLogId,
      includeContent: d.includeContent
    });
    if (log.instanceId != gatewayInstanceId) {
      throw new ServiceError(notFoundError('ai_gateway_inference_log', d.inferenceLogId));
    }

    return log;
  }
}

export let aiGatewayInferenceLogService = Service.create(
  'aiGatewayInferenceLogService',
  () => new AiGatewayInferenceLogServiceImpl()
).build();
