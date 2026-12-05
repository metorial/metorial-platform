import { badRequestError, ServiceError } from '@lowerdeck/error';
import { v } from '@lowerdeck/validation';
import { aiGatewayPlaygroundService } from '@metorial/module-ai-gateway';
import { aiGatewayPlaygroundSessionPresenter } from '@metorial/presenters';
import { Controller } from '@metorial/rest';
import { checkAccess } from '../../../middleware/checkAccess';
import { instancePath } from '../../../middleware/instanceGroup';
import { aiGatewayInstanceGroup, aiGatewayWriteScopes } from './_middleware';
import {
  toGatewayVirtualModelDefinition,
  virtualModelDefinitionValidator,
  virtualModelForcedSignalsValidator,
  virtualModelRequestMetadataValidator
} from './virtualModelDefinition';

export let aiGatewayPlaygroundController = Controller.create(
  {
    name: 'AI gateway playground',
    description:
      'Short-lived sessions for sending requests to the AI gateway from the dashboard, optionally through an unsaved virtual model draft or with forced signal values.'
  },
  {
    createSession: aiGatewayInstanceGroup
      .post(
        instancePath('ai-gateway/playground/sessions', 'aiGateway.playground.sessions.create'),
        {
          name: 'Create AI gateway playground session',
          description:
            'Creates a token that is valid for 15 minutes and returns it with the inference URL to send requests to. Requests made with it go through limits, routing, billing and logging like any other and are logged with source `playground`. Create a new session to change the virtual model settings.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          virtual_model_id: v.optional(
            v.string({
              description:
                "A virtual model whose requests should use the session's version, draft or forced signals. Requests for other models are routed as usual."
            })
          ),
          version_id: v.optional(
            v.string({
              description:
                'Route the virtual model with this version instead of its current one. Needs virtual_model_id.'
            })
          ),
          draft_definition: v.optional(virtualModelDefinitionValidator, {
            description:
              'Route the virtual model with this unsaved definition. Needs virtual_model_id and takes precedence over version_id.'
          }),
          forced_signals: v.optional(virtualModelForcedSignalsValidator),
          metadata: v.optional(virtualModelRequestMetadataValidator, {
            description:
              'Request metadata to add to every request of the session, e.g. a stickiness key. Metadata sent with a request takes precedence.'
          })
        })
      )
      .output(aiGatewayPlaygroundSessionPresenter)
      .do(async ctx => {
        if (
          !ctx.body.virtual_model_id &&
          (ctx.body.version_id || ctx.body.draft_definition || ctx.body.forced_signals)
        ) {
          throw new ServiceError(
            badRequestError({
              message:
                'version_id, draft_definition and forced_signals apply to a virtual model. Pass virtual_model_id as well.'
            })
          );
        }

        let session = await aiGatewayPlaygroundService.createSession({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          input: {
            virtualModel: ctx.body.virtual_model_id
              ? {
                  id: ctx.body.virtual_model_id,
                  versionId: ctx.body.version_id,
                  draftDefinition: ctx.body.draft_definition
                    ? toGatewayVirtualModelDefinition(ctx.body.draft_definition)
                    : undefined,
                  forcedSignals: ctx.body.forced_signals
                }
              : undefined,
            metadata: ctx.body.metadata
          }
        });

        return aiGatewayPlaygroundSessionPresenter.present({ session });
      })
  }
);
