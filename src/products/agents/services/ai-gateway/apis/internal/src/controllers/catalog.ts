import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import {
  catalogService,
  catalogSyncService,
  getInstanceModelUsage
} from '@mtsrc/ai-gateway-module-catalog';
import { routeService } from '@mtsrc/ai-gateway-module-routing';
import {
  modelCapabilityFilters,
  modelInputModalities,
  modelListOrders
} from '@mtsrc/ai-gateway-spec';
import {
  catalogSyncPresenter,
  labPresenter,
  modelPresenter,
  offeringPresenter,
  providerPresenter
} from '../presenters/catalog';
import { app, instanceApp } from './_app';
import { idList } from './_filters';

export let catalogController = app.controller({
  listLabs: app
    .handler()
    .input(Paginator.validate(v.object({ ids: idList })))
    .do(async ctx => {
      let list = await (await catalogService.listLabs({ ids: ctx.input.ids })).run(ctx.input);

      return Paginator.presentLight(list, labPresenter);
    }),

  listProviders: app
    .handler()
    .input(Paginator.validate(v.object({ ids: idList })))
    .do(async ctx => {
      let list = await (
        await catalogService.listProviders({ ids: ctx.input.ids })
      ).run(ctx.input);

      return Paginator.presentLight(list, providerPresenter);
    }),

  listModels: instanceApp
    .handler()
    .input(
      Paginator.validate(
        v.object({
          organizationId: v.string(),
          instanceId: v.string(),
          ids: idList,
          labSlugs: v.optional(v.array(v.string())),
          kinds: v.optional(v.array(v.string())),
          search: v.optional(v.string({ modifiers: [v.maxLength(200)] })),
          capabilities: v.optional(v.array(v.enumOf(modelCapabilityFilters))),
          inputModalities: v.optional(v.array(v.enumOf(modelInputModalities))),
          providerSlugs: v.optional(v.array(v.string())),
          available: v.optional(v.boolean()),
          orderBy: v.optional(v.enumOf(modelListOrders))
        })
      )
    )
    .do(async ctx => {
      let availableFilter =
        ctx.input.available === undefined
          ? undefined
          : await routeService.availableModelFilter({ instance: ctx.instance });

      let paginator = await catalogService.listModels({
        ids: ctx.input.ids,
        labSlugs: ctx.input.labSlugs,
        kinds: ctx.input.kinds,
        search: ctx.input.search,
        capabilities: ctx.input.capabilities,
        inputModalities: ctx.input.inputModalities,
        providerSlugs: ctx.input.providerSlugs,
        restrictTo: availableFilter
          ? ctx.input.available
            ? availableFilter
            : { NOT: availableFilter }
          : undefined,
        orderBy: ctx.input.orderBy,
        pricesFor: models => routeService.getModelPrices({ instance: ctx.instance, models }),
        usageFor: () => getInstanceModelUsage({ instanceOid: ctx.instance.oid })
      });
      let list = await paginator.run(ctx.input);
      let access = await routeService.getModelAccess({
        instance: ctx.instance,
        models: list.items
      });

      return Paginator.presentLight(list, model => ({
        ...modelPresenter(model),
        ...access.get(model.oid)!
      }));
    }),

  getModel: instanceApp
    .handler()
    .input(
      v.object({ organizationId: v.string(), instanceId: v.string(), modelId: v.string() })
    )
    .do(async ctx => {
      let model = await catalogService.getModel({ modelId: ctx.input.modelId });
      let access = await routeService.getModelAccess({
        instance: ctx.instance,
        models: [model]
      });

      return { ...modelPresenter(model), ...access.get(model.oid)! };
    }),

  listOfferings: app
    .handler()
    .input(Paginator.validate(v.object({ modelIds: idList, providerSlugs: idList })))
    .do(async ctx => {
      let paginator = await catalogService.listOfferings({
        modelIds: ctx.input.modelIds,
        providerSlugs: ctx.input.providerSlugs
      });
      let list = await paginator.run(ctx.input);

      return Paginator.presentLight(list, offeringPresenter);
    }),

  resolveModel: app
    .handler()
    .input(v.object({ model: v.string({ modifiers: [v.minLength(1)] }) }))
    .do(async ctx => {
      let resolved = await routeService.resolveModel({ model: ctx.input.model });
      let model = await catalogService.getModel({ modelId: resolved.model.slug });

      return {
        object: 'ai_gateway#model_resolution',
        requested: ctx.input.model,
        request: resolved.request,
        via: resolved.via,
        model: modelPresenter(model)
      };
    }),

  getSyncStatus: app
    .handler()
    .input(v.object({}))
    .do(async () => catalogSyncPresenter(await catalogSyncService.getStatus())),

  requestSync: app
    .handler()
    .input(v.object({}))
    .do(async () => {
      await catalogSyncService.requestSync();

      return { requested: true };
    })
});
