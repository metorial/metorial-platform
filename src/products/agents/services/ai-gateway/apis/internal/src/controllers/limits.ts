import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import { limitService } from '@mtsrc/ai-gateway-module-access';
import { limitUsageService } from '@mtsrc/ai-gateway-module-limits';
import {
  gatewayLimitMetrics,
  gatewayLimitModes,
  gatewayLimitScopes,
  limitAmountSchema,
  limitInputSchema,
  limitIntervalSchema,
  limitModeSchema,
  limitNameSchema
} from '@mtsrc/ai-gateway-spec';
import { limitPresenter, limitUsageReadPresenter } from '../presenters/limits';
import { app, instanceApp } from './_app';

let idList = v.optional(
  v.array(v.string({ modifiers: [v.minLength(1)] }), { modifiers: [v.maxLength(200)] })
);

let limitOwnerInput = v.union([
  v.object({ scope: v.literal('instance') }),
  v.object({ scope: v.literal('token'), tokenId: v.string({ modifiers: [v.minLength(1)] }) }),
  v.object({
    scope: v.literal('consumer'),
    consumerRef: v.string({ modifiers: [v.minLength(1)] })
  })
]);

export let limitsController = app.controller({
  usage: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),
        limitIds: idList
      })
    )
    .do(async ctx =>
      limitUsageReadPresenter(
        await limitUsageService.readForIds({
          instance: ctx.instance,
          limitIds: ctx.input.limitIds
        })
      )
    )
});

export let limitController = app.controller({
  create: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),
        owner: limitOwnerInput,
        input: limitInputSchema,
        createdByRef: v.optional(v.string())
      })
    )
    .do(async ctx => {
      let limit = await limitService.createLimit({
        instance: ctx.instance,
        owner: ctx.input.owner,
        input: ctx.input.input,
        createdByRef: ctx.input.createdByRef
      });

      let usage = await limitUsageService.read({ instance: ctx.instance, limits: [limit] });

      return limitPresenter(limit, usage.limits.get(limit.id) ?? null);
    }),

  get: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),
        limitId: v.string()
      })
    )
    .do(async ctx => {
      let limit = await limitService.getLimitById({
        instance: ctx.instance,
        limitId: ctx.input.limitId
      });

      let usage = await limitUsageService.read({ instance: ctx.instance, limits: [limit] });

      return limitPresenter(limit, usage.limits.get(limit.id) ?? null);
    }),

  list: instanceApp
    .handler()
    .input(
      Paginator.validate(
        v.object({
          organizationId: v.string(),
          instanceId: v.string(),
          scopes: v.optional(v.array(v.enumOf(gatewayLimitScopes))),
          tokenId: v.optional(v.string()),
          consumerRef: v.optional(v.string()),
          metrics: v.optional(v.array(v.enumOf(gatewayLimitMetrics))),
          modes: v.optional(v.array(v.enumOf(gatewayLimitModes))),
          ids: idList
        })
      )
    )
    .do(async ctx => {
      let paginator = await limitService.listLimits({
        instance: ctx.instance,
        scopes: ctx.input.scopes,
        tokenId: ctx.input.tokenId,
        consumerRef: ctx.input.consumerRef,
        metrics: ctx.input.metrics,
        modes: ctx.input.modes,
        ids: ctx.input.ids
      });
      let list = await paginator.run(ctx.input);

      let usage = await limitUsageService.read({ instance: ctx.instance, limits: list.items });

      return Paginator.presentLight(list, limit =>
        limitPresenter(limit, usage.limits.get(limit.id) ?? null)
      );
    }),

  update: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),
        limitId: v.string(),

        name: v.optional(v.nullable(limitNameSchema)),
        amount: v.optional(limitAmountSchema),
        interval: v.optional(limitIntervalSchema),
        mode: v.optional(limitModeSchema)
      })
    )
    .do(async ctx => {
      let existing = await limitService.getLimitById({
        instance: ctx.instance,
        limitId: ctx.input.limitId
      });

      let limit = await limitService.updateLimit({
        instance: ctx.instance,
        limit: existing,
        input: {
          name: ctx.input.name,
          amount: ctx.input.amount,
          interval: ctx.input.interval,
          mode: ctx.input.mode
        }
      });

      let usage = await limitUsageService.read({ instance: ctx.instance, limits: [limit] });

      return limitPresenter(limit, usage.limits.get(limit.id) ?? null);
    }),

  delete: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),
        limitId: v.string()
      })
    )
    .do(async ctx => {
      let existing = await limitService.getLimitById({
        instance: ctx.instance,
        limitId: ctx.input.limitId
      });

      let limit = await limitService.deleteLimit({ instance: ctx.instance, limit: existing });

      return limitPresenter(limit, null);
    })
});
