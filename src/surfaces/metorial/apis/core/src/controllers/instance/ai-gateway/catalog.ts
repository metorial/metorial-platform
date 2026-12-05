import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import { aiGatewayCatalogService } from '@metorial/module-ai-gateway';
import {
  aiGatewayLabPresenter,
  aiGatewayModelOfferingPresenter,
  aiGatewayModelPresenter,
  aiGatewayModelResolutionPresenter,
  aiGatewayProviderPresenter
} from '@metorial/presenters';
import { Controller } from '@metorial/rest';
import { normalizeArrayParam } from '../../../lib/normalizeArrayParam';
import { requireParam } from '../../../lib/requireParam';
import { checkAccess } from '../../../middleware/checkAccess';
import { instancePath } from '../../../middleware/instanceGroup';
import { aiGatewayInstanceGroup, aiGatewayReadScopes } from './_middleware';
import { idFilter } from './_filters';

let modelCapabilities = [
  'tools',
  'structured_output',
  'reasoning',
  'prompt_caching',
  'attachments',
  'temperature'
] as const;

let inputModalities = ['text', 'image', 'audio', 'video', 'pdf', 'file'] as const;

let modelOrders = [
  'recommended',
  'name',
  'context',
  'released',
  'input_price',
  'output_price'
] as const;

export let aiGatewayModelGroup = aiGatewayInstanceGroup.use(async ctx => {
  let model = await aiGatewayCatalogService.getModel({
    instance: ctx.instance,
    modelId: requireParam(ctx.params, 'modelId')
  });

  return { model };
});

export let aiGatewayLabController = Controller.create(
  {
    name: 'AI gateway labs',
    description:
      'The labs that make the models in the AI gateway catalog, e.g. Anthropic or OpenAI.'
  },
  {
    list: aiGatewayInstanceGroup
      .get(instancePath('ai-gateway/labs', 'aiGateway.labs.list'), {
        name: 'List AI gateway labs',
        description: 'Returns a paginated list of the labs in the catalog.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .outputList(aiGatewayLabPresenter)
      .query(
        'default',
        Paginator.validate(v.object({ id: idFilter('Only labs with one of these IDs.') }))
      )
      .do(async ctx => {
        let paginator = aiGatewayCatalogService.listLabs({
          ids: normalizeArrayParam(ctx.query.id)
        });
        let list = await paginator.run(ctx.query);

        return Paginator.present(list, lab => aiGatewayLabPresenter.present({ lab }));
      })
  }
);

export let aiGatewayProviderController = Controller.create(
  {
    name: 'AI gateway providers',
    description:
      'The providers that serve models in the AI gateway catalog, e.g. OpenAI, Amazon Bedrock or OpenRouter.'
  },
  {
    list: aiGatewayInstanceGroup
      .get(instancePath('ai-gateway/providers', 'aiGateway.providers.list'), {
        name: 'List AI gateway providers',
        description:
          'Returns a paginated list of the providers in the catalog, including whether you can connect your own account for each.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .outputList(aiGatewayProviderPresenter)
      .query(
        'default',
        Paginator.validate(v.object({ id: idFilter('Only providers with one of these IDs.') }))
      )
      .do(async ctx => {
        let paginator = aiGatewayCatalogService.listProviders({
          ids: normalizeArrayParam(ctx.query.id)
        });
        let list = await paginator.run(ctx.query);

        return Paginator.present(list, provider =>
          aiGatewayProviderPresenter.present({ provider })
        );
      })
  }
);

export let aiGatewayModelController = Controller.create(
  {
    name: 'AI gateway models',
    description:
      'The models in the AI gateway catalog, with their capabilities and limits. The catalog is shared by all instances and kept up to date by Metorial.'
  },
  {
    list: aiGatewayInstanceGroup
      .get(instancePath('ai-gateway/models', 'aiGateway.models.list'), {
        name: 'List AI gateway models',
        description:
          'Returns a paginated list of the models in the catalog that are not retired, each with whether this instance can route requests to it.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .outputList(aiGatewayModelPresenter)
      .query(
        'default',
        Paginator.validate(
          v.object({
            id: idFilter('Only models with one of these IDs.'),
            lab: v.optional(v.union([v.string(), v.array(v.string())]), {
              description:
                'Only models made by one of the labs with these slugs, e.g. `anthropic` or `openai`.'
            }),
            kind: v.optional(v.union([v.string(), v.array(v.string())]), {
              description:
                'Only models of one of these kinds: chat, embedding, reranking, image, video, speech, transcription, realtime, audio, decision or other.'
            }),
            search: v.optional(
              v.string({
                description: 'Only models whose slug or name contains this text',
                examples: ['sonnet'],
                modifiers: [v.maxLength(200)]
              })
            ),
            capability: v.optional(
              v.union([v.enumOf(modelCapabilities), v.array(v.enumOf(modelCapabilities))]),
              {
                description:
                  'Only models that support all of these capabilities. `reasoning` and `prompt_caching` match models with any reasoning or prompt cache support.'
              }
            ),
            input_modality: v.optional(
              v.union([v.enumOf(inputModalities), v.array(v.enumOf(inputModalities))]),
              { description: 'Only models that accept all of these kinds of content.' }
            ),
            provider: v.optional(v.union([v.string(), v.array(v.string())]), {
              description:
                'Only models offered by one of the providers with these slugs, e.g. `openai` or `bedrock`, whether or not you have a connection to them.'
            }),
            available: v.optional(v.boolean(), {
              description:
                'Only models this instance can (`true`) or cannot (`false`) route requests to right now. See `availability`.'
            }),
            order_by: v.optional(v.enumOf(modelOrders), {
              description:
                'What to sort by, in the direction given by `order`. `recommended` puts the models this instance used in the last 30 days first, most used first, then the rest with the newest models of well-known labs on top. `context` sorts by `context_window`, `released` by `release_date`, and `input_price` and `output_price` by the input and output price in `pricing`. Models without a value come last. Defaults to sorting by ID.'
            })
          })
        )
      )
      .do(async ctx => {
        let paginator = aiGatewayCatalogService.listModels({
          instance: ctx.instance,
          ids: normalizeArrayParam(ctx.query.id),
          labSlugs: normalizeArrayParam(ctx.query.lab),
          kinds: normalizeArrayParam(ctx.query.kind),
          search: ctx.query.search,
          capabilities: normalizeArrayParam(ctx.query.capability),
          inputModalities: normalizeArrayParam(ctx.query.input_modality),
          providerSlugs: normalizeArrayParam(ctx.query.provider),
          available: ctx.query.available,
          orderBy: ctx.query.order_by
        });
        let list = await paginator.run(ctx.query);

        return Paginator.present(list, model => aiGatewayModelPresenter.present({ model }));
      }),

    get: aiGatewayModelGroup
      .get(instancePath('ai-gateway/models/:modelId', 'aiGateway.models.get'), {
        name: 'Get AI gateway model',
        description:
          'Retrieves a model by ID or slug. URL-encode the slash of a slug, e.g. anthropic%2Fclaude-sonnet-4.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .output(aiGatewayModelPresenter)
      .do(async ctx => aiGatewayModelPresenter.present({ model: ctx.model })),

    resolve: aiGatewayInstanceGroup
      .post(instancePath('ai-gateway/models/resolve', 'aiGateway.models.resolve'), {
        name: 'Resolve AI gateway model',
        description:
          'Finds the catalog model a model string refers to, the same way the gateway does for requests. Accepts slugs, names providers use for a model, and provider-pinned names like openai:gpt-4o.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .body(
        'default',
        v.object({
          model: v.string({
            description: 'The model string to resolve, as it would be sent to the gateway',
            examples: ['claude-sonnet-4-20250514', 'openai:gpt-4o'],
            modifiers: [v.minLength(1)]
          })
        })
      )
      .output(aiGatewayModelResolutionPresenter)
      .do(async ctx => {
        let resolution = await aiGatewayCatalogService.resolveModel({ model: ctx.body.model });

        return aiGatewayModelResolutionPresenter.present({ resolution });
      })
  }
);

export let aiGatewayModelOfferingController = Controller.create(
  {
    name: 'AI gateway model offerings',
    description:
      'How each provider serves a model: its id for the model, pricing, limits and capabilities.'
  },
  {
    list: aiGatewayInstanceGroup
      .get(instancePath('ai-gateway/model-offerings', 'aiGateway.modelOfferings.list'), {
        name: 'List AI gateway model offerings',
        description:
          'Returns a paginated list of the offerings in the catalog that are not retired.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .outputList(aiGatewayModelOfferingPresenter)
      .query(
        'default',
        Paginator.validate(
          v.object({
            model_id: idFilter('Only offerings of the models with these IDs or slugs.', [
              'anthropic/claude-sonnet-4'
            ]),
            provider: idFilter('Only offerings of the providers with these slugs.', [
              'bedrock'
            ])
          })
        )
      )
      .do(async ctx => {
        let paginator = aiGatewayCatalogService.listOfferings({
          modelIds: normalizeArrayParam(ctx.query.model_id),
          providerSlugs: normalizeArrayParam(ctx.query.provider)
        });
        let list = await paginator.run(ctx.query);

        return Paginator.present(list, offering =>
          aiGatewayModelOfferingPresenter.present({ offering })
        );
      })
  }
);
