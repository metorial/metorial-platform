import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import { aiGatewayConsumerService, aiGatewayTokenService } from '@metorial/module-ai-gateway';
import { aiGatewayTokenPresenter } from '@metorial/presenters';
import { Controller } from '@metorial/rest';
import { normalizeArrayParam } from '../../../lib/normalizeArrayParam';
import { requireParam } from '../../../lib/requireParam';
import { checkAccess } from '../../../middleware/checkAccess';
import { instancePath } from '../../../middleware/instanceGroup';
import {
  aiGatewayInstanceGroup,
  aiGatewayReadScopes,
  aiGatewayWriteScopes
} from './_middleware';
import {
  allowedModelsValidator,
  guardrailPolicyValidator,
  tokenLimitsValidator,
  tokenMetadataValidator,
  toGuardrailPolicy
} from './_validators';
import { idFilter } from './_filters';

export let aiGatewayTokenGroup = aiGatewayInstanceGroup.use(async ctx => {
  let gatewayToken = await aiGatewayTokenService.get({
    instance: ctx.instance,
    gatewayTokenId: requireParam(ctx.params, 'tokenId')
  });

  return { gatewayToken };
});

let tokenStatuses = ['active', 'expired', 'revoked'] as const;

let nameValidator = v.string({
  description: 'A name for the token',
  modifiers: [v.minLength(1), v.maxLength(200)]
});

export let aiGatewayTokenController = Controller.create(
  {
    name: 'AI gateway tokens',
    description:
      'API keys for the AI gateway. Each token can be limited to certain models and can have limits of its own.'
  },
  {
    list: aiGatewayInstanceGroup
      .get(instancePath('ai-gateway/tokens', 'aiGateway.tokens.list'), {
        name: 'List AI gateway tokens',
        description:
          'Returns a paginated list of tokens. Expired and revoked tokens are included unless you filter by `status`.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .outputList(aiGatewayTokenPresenter)
      .query(
        'default',
        Paginator.validate(
          v.object({
            id: idFilter('Only tokens with one of these IDs.'),
            consumer_id: idFilter('Only tokens created for one of these consumers.'),
            has_consumer: v.optional(
              v.boolean({
                description:
                  'Pass `true` for only tokens created for a consumer, or `false` for only tokens without one.'
              })
            ),
            status: v.optional(
              v.union([v.enumOf(tokenStatuses), v.array(v.enumOf(tokenStatuses))]),
              {
                description:
                  'Only tokens in one of these states. `active` tokens accept requests, `expired` tokens passed their `expires_at`, and `revoked` tokens were revoked, whether or not they had also expired.'
              }
            ),
            search: v.optional(
              v.string({
                description:
                  "Only tokens whose name, prefix or consumer name contains this text, ignoring case, or whose ID or consumer's ID equals it.",
                examples: ['backend'],
                modifiers: [v.maxLength(200)]
              })
            )
          })
        )
      )
      .do(async ctx => {
        let consumerRefs = await aiGatewayConsumerService.resolveRefs({
          instance: ctx.instance,
          consumerIds: normalizeArrayParam(ctx.query.consumer_id)
        });

        let paginator = aiGatewayTokenService.list({
          instance: ctx.instance,
          ids: normalizeArrayParam(ctx.query.id),
          consumerRefs,
          hasConsumer: ctx.query.has_consumer,
          statuses: normalizeArrayParam(ctx.query.status),
          search: ctx.query.search
        });
        let list = await paginator.run(ctx.query);
        let consumers = await aiGatewayConsumerService.findForRefs({
          instance: ctx.instance,
          refs: list.items.map(gatewayToken => gatewayToken.consumerRef)
        });

        return Paginator.present(list, gatewayToken =>
          aiGatewayTokenPresenter.present({
            gatewayToken,
            consumer: consumers.get(gatewayToken.consumerRef)
          })
        );
      }),

    get: aiGatewayTokenGroup
      .get(instancePath('ai-gateway/tokens/:tokenId', 'aiGateway.tokens.get'), {
        name: 'Get AI gateway token',
        description: 'Retrieves a token by ID. The secret is never returned again.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .output(aiGatewayTokenPresenter)
      .do(async ctx => {
        let consumers = await aiGatewayConsumerService.findForRefs({
          instance: ctx.instance,
          refs: [ctx.gatewayToken.consumerRef]
        });

        return aiGatewayTokenPresenter.present({
          gatewayToken: ctx.gatewayToken,
          consumer: consumers.get(ctx.gatewayToken.consumerRef)
        });
      }),

    create: aiGatewayInstanceGroup
      .post(instancePath('ai-gateway/tokens', 'aiGateway.tokens.create'), {
        name: 'Create AI gateway token',
        description:
          'Creates a token. The response contains the secret, which is shown only this once.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          name: nameValidator,
          consumer_id: v.optional(
            v.string({
              description:
                'The consumer the token is for. Requests made with it can be filtered by this consumer in inference logs and usage, and virtual model rules can route on it. Cannot be changed afterwards.'
            })
          ),
          allowed_models: v.optional(allowedModelsValidator),
          limits: v.optional(tokenLimitsValidator),
          metadata: v.optional(tokenMetadataValidator),
          guardrails: v.optional(
            v.nullable(guardrailPolicyValidator, {
              description:
                "Guardrails for requests made with this token, replacing the instance's guardrails as a whole. Omit or pass `null` to use the instance's guardrails. Pass an empty object to turn guardrails off for this token."
            })
          ),
          expires_at: v.optional(
            v.date({ description: 'When the token stops working. Omit for no expiry.' })
          )
        })
      )
      .output(aiGatewayTokenPresenter)
      .do(async ctx => {
        let { secret, ...gatewayToken } = await aiGatewayTokenService.create({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          input: {
            name: ctx.body.name,
            consumerId: ctx.body.consumer_id,
            allowedModels: ctx.body.allowed_models,
            limits: ctx.body.limits,
            metadata: ctx.body.metadata,
            guardrails: ctx.body.guardrails && toGuardrailPolicy(ctx.body.guardrails),
            expiresAt: ctx.body.expires_at
          }
        });

        let consumers = await aiGatewayConsumerService.findForRefs({
          instance: ctx.instance,
          refs: [gatewayToken.consumerRef]
        });

        return aiGatewayTokenPresenter.present({
          gatewayToken,
          secret,
          consumer: consumers.get(gatewayToken.consumerRef)
        });
      }),

    update: aiGatewayTokenGroup
      .patch(instancePath('ai-gateway/tokens/:tokenId', 'aiGateway.tokens.update'), {
        name: 'Update AI gateway token',
        description:
          'Updates the name, allowed models, metadata, guardrails or expiry of a token. Limits are managed with the limits endpoints.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          name: v.optional(nameValidator),
          allowed_models: v.optional(allowedModelsValidator),
          metadata: v.optional(tokenMetadataValidator),
          guardrails: v.optional(
            v.nullable(guardrailPolicyValidator, {
              description:
                "Guardrails for requests made with this token, replacing the instance's guardrails as a whole. Pass `null` to use the instance's guardrails again, or an empty object to turn guardrails off for this token."
            })
          ),
          expires_at: v.optional(
            v.nullable(
              v.date({
                description: 'When the token stops working. Pass null to never expire.'
              })
            )
          )
        })
      )
      .output(aiGatewayTokenPresenter)
      .do(async ctx => {
        let gatewayToken = await aiGatewayTokenService.update({
          instance: ctx.instance,
          gatewayToken: ctx.gatewayToken,
          auditScope: ctx.auditScope,
          input: {
            name: ctx.body.name,
            allowedModels: ctx.body.allowed_models,
            metadata: ctx.body.metadata,
            guardrails: ctx.body.guardrails && toGuardrailPolicy(ctx.body.guardrails),
            expiresAt: ctx.body.expires_at
          }
        });

        let consumers = await aiGatewayConsumerService.findForRefs({
          instance: ctx.instance,
          refs: [gatewayToken.consumerRef]
        });

        return aiGatewayTokenPresenter.present({
          gatewayToken,
          consumer: consumers.get(gatewayToken.consumerRef)
        });
      }),

    revoke: aiGatewayTokenGroup
      .post(instancePath('ai-gateway/tokens/:tokenId/revoke', 'aiGateway.tokens.revoke'), {
        name: 'Revoke AI gateway token',
        description: 'Revokes a token. Requests made with it are rejected from then on.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .output(aiGatewayTokenPresenter)
      .do(async ctx => {
        let gatewayToken = await aiGatewayTokenService.revoke({
          instance: ctx.instance,
          gatewayToken: ctx.gatewayToken,
          auditScope: ctx.auditScope
        });

        let consumers = await aiGatewayConsumerService.findForRefs({
          instance: ctx.instance,
          refs: [gatewayToken.consumerRef]
        });

        return aiGatewayTokenPresenter.present({
          gatewayToken,
          consumer: consumers.get(gatewayToken.consumerRef)
        });
      })
  }
);
