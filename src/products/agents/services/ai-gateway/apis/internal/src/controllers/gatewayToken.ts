import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import { gatewayTokenService } from '@mtsrc/ai-gateway-module-access';
import { instanceService } from '@mtsrc/ai-gateway-module-scope';
import { playgroundSessionService } from '@mtsrc/ai-gateway-module-virtual-models';
import {
  forcedSignalsSchema,
  gatewayTokenMetadataSchema,
  gatewayTokenStatuses,
  guardrailPolicySchema,
  limitInputSchema,
  maxLimitsPerOwner,
  requestMetadataSchema,
  virtualModelDefinitionSchema
} from '@mtsrc/ai-gateway-spec';
import { gatewayTokenPresenter } from '../presenters/gatewayToken';
import { app, instanceApp, organizationApp } from './_app';
import { idList } from './_filters';

let allowedModelsSchema = v.array(
  v.string({ modifiers: [v.minLength(1), v.maxLength(200)] }),
  {
    modifiers: [v.maxLength(200)]
  }
);

export let gatewayTokenController = app.controller({
  create: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),

        name: v.string({ modifiers: [v.minLength(1)] }),
        consumerRef: v.optional(v.string()),

        allowedModels: v.optional(allowedModelsSchema),
        limits: v.optional(
          v.array(limitInputSchema, { modifiers: [v.maxLength(maxLimitsPerOwner)] })
        ),
        metadata: v.optional(gatewayTokenMetadataSchema),
        guardrails: v.optional(v.nullable(guardrailPolicySchema)),
        createdByRef: v.optional(v.string()),

        expiresAt: v.optional(v.date())
      })
    )
    .do(async ctx => {
      let { gatewayToken, secret } = await gatewayTokenService.createGatewayToken({
        organization: ctx.organization,
        instance: ctx.instance,
        input: {
          name: ctx.input.name,
          consumerRef: ctx.input.consumerRef,
          allowedModels: ctx.input.allowedModels,
          limits: ctx.input.limits,
          metadata: ctx.input.metadata,
          guardrails: ctx.input.guardrails,
          createdByRef: ctx.input.createdByRef,
          expiresAt: ctx.input.expiresAt
        }
      });

      return { ...gatewayTokenPresenter(gatewayToken), secret };
    }),

  createPlaygroundSession: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),
        actorRef: v.optional(v.string({ modifiers: [v.maxLength(200)] })),

        virtualModel: v.optional(
          v.object({
            id: v.string(),
            versionId: v.optional(v.string()),
            draftDefinition: v.optional(virtualModelDefinitionSchema),
            forcedSignals: v.optional(forcedSignalsSchema)
          })
        ),
        metadata: v.optional(requestMetadataSchema)
      })
    )
    .do(async ctx => {
      let { gatewayToken, secret, session } = await playgroundSessionService.createSession({
        scope: { organization: ctx.organization, instance: ctx.instance },
        actorRef: ctx.input.actorRef,
        input: { virtualModel: ctx.input.virtualModel, metadata: ctx.input.metadata }
      });

      return {
        object: 'ai_gateway#playground_session',
        id: gatewayToken.id,
        secret,
        session,
        expiresAt: gatewayToken.expiresAt!,
        createdAt: gatewayToken.createdAt
      };
    }),

  get: organizationApp
    .handler()
    .input(v.object({ organizationId: v.string(), gatewayTokenId: v.string() }))
    .do(async ctx => {
      let gatewayToken = await gatewayTokenService.getGatewayTokenById({
        organization: ctx.organization,
        gatewayTokenId: ctx.input.gatewayTokenId
      });

      return gatewayTokenPresenter(gatewayToken);
    }),

  getMany: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),
        gatewayTokenIds: v.array(v.string(), { modifiers: [v.maxLength(200)] })
      })
    )
    .do(async ctx => {
      let gatewayTokens = await gatewayTokenService.findGatewayTokensByIds({
        organization: ctx.organization,
        instance: ctx.instance,
        gatewayTokenIds: ctx.input.gatewayTokenIds
      });

      return { items: gatewayTokens.map(gatewayTokenPresenter) };
    }),

  list: organizationApp
    .handler()
    .input(
      Paginator.validate(
        v.object({
          organizationId: v.string(),
          instanceId: v.optional(v.string()),
          ids: idList,
          consumerRefs: idList,
          hasConsumer: v.optional(v.boolean()),
          statuses: v.optional(v.array(v.enumOf(gatewayTokenStatuses))),
          search: v.optional(v.string({ modifiers: [v.maxLength(200)] }))
        })
      )
    )
    .do(async ctx => {
      let instance = ctx.input.instanceId
        ? await instanceService.getInstanceById({
            organization: ctx.organization,
            instanceId: ctx.input.instanceId,
            includeArchived: true
          })
        : undefined;

      let paginator = await gatewayTokenService.listGatewayTokens({
        organization: ctx.organization,
        instance,
        ids: ctx.input.ids,
        consumerRefs: ctx.input.consumerRefs,
        hasConsumer: ctx.input.hasConsumer,
        statuses: ctx.input.statuses,
        search: ctx.input.search
      });
      let list = await paginator.run(ctx.input);

      return Paginator.presentLight(list, gatewayTokenPresenter);
    }),

  update: organizationApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        gatewayTokenId: v.string(),

        name: v.optional(v.string({ modifiers: [v.minLength(1)] })),
        allowedModels: v.optional(allowedModelsSchema),
        metadata: v.optional(gatewayTokenMetadataSchema),
        guardrails: v.optional(v.nullable(guardrailPolicySchema)),

        expiresAt: v.optional(v.nullable(v.date()))
      })
    )
    .do(async ctx => {
      let gatewayToken = await gatewayTokenService.getGatewayTokenById({
        organization: ctx.organization,
        gatewayTokenId: ctx.input.gatewayTokenId
      });

      let updated = await gatewayTokenService.updateGatewayToken({
        gatewayToken,
        input: {
          name: ctx.input.name,
          allowedModels: ctx.input.allowedModels,
          metadata: ctx.input.metadata,
          guardrails: ctx.input.guardrails,
          expiresAt: ctx.input.expiresAt
        }
      });

      return gatewayTokenPresenter(updated);
    }),

  revoke: organizationApp
    .handler()
    .input(v.object({ organizationId: v.string(), gatewayTokenId: v.string() }))
    .do(async ctx => {
      let gatewayToken = await gatewayTokenService.getGatewayTokenById({
        organization: ctx.organization,
        gatewayTokenId: ctx.input.gatewayTokenId
      });

      let revoked = await gatewayTokenService.revokeGatewayToken({ gatewayToken });

      return gatewayTokenPresenter(revoked);
    })
});
