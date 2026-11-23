import { preconditionFailedError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import { aiGatewaySettings } from '../env';
import type { AiGateway, AiGatewayInput } from '../lib/client';
import type { ScopedInstance } from '../lib/scope';
import { aiGatewayTenantService } from './aiGatewayTenant';

export let aiGatewayPlaygroundDialects = [
  { dialect: 'openai_chat', path: '/v1/chat/completions' },
  { dialect: 'open_responses', path: '/v1/responses' },
  { dialect: 'anthropic_messages', path: '/v1/messages' }
] as const;

class AiGatewayPlaygroundServiceImpl {
  // Sessions are not audited: the dashboard opens one per Test tab, and the requests they make are
  // in the inference logs with the actor.
  async createSession(d: {
    instance: ScopedInstance;
    auditScope: AuditScope;
    input: Omit<
      AiGatewayInput<AiGateway['gatewayToken']['createPlaygroundSession']>,
      'actorRef'
    >;
  }) {
    let inferenceUrl = aiGatewaySettings.publicInferenceUrl;
    if (!inferenceUrl) {
      throw new ServiceError(
        preconditionFailedError({
          message:
            'The AI gateway playground is not available because no public inference URL is configured.'
        })
      );
    }

    let { gateway, scope } = await aiGatewayTenantService.ensure(d);

    let session = await gateway.gatewayToken.createPlaygroundSession({
      ...d.input,
      ...scope,
      actorRef: d.auditScope.actor.id
    });

    return { ...session, inferenceUrl, dialects: aiGatewayPlaygroundDialects };
  }
}

export let aiGatewayPlaygroundService = Service.create(
  'aiGatewayPlaygroundService',
  () => new AiGatewayPlaygroundServiceImpl()
).build();
