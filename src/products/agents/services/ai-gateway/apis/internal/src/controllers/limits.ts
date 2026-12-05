import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import { limitService } from '@mtsrc/ai-gateway-module-access';
import { limitUsageService } from '@mtsrc/ai-gateway-module-limits';
import {
  gatewayLimitMetrics,
  gatewayLimitModes,
  gatewayLimitPools,
  limitAmountSchema,
  limitInputSchema,
  limitIntervalSchema,
  limitModeSchema,
  limitNameSchema
} from '@mtsrc/ai-gateway-spec';
import { limitPresenter, limitUsageReadPresenter } from '../presenters/limits';
import { app, instanceApp } from './_app';
import { rulesetOwnerInput } from './_owner';

let idList = v.optional(
  v.array(v.string({ modifiers: [v.minLength(1)] }), { modifiers: [v.maxLength(200)] })
);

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
        owner: rulesetOwnerInput,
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
          owner: v.optional(rulesetOwnerInput),
          metrics: v.optional(v.array(v.enumOf(gatewayLimitMetrics))),
          modes: v.optional(v.array(v.enumOf(gatewayLimitModes))),
          pools: v.optional(v.array(v.enumOf(gatewayLimitPools))),
          ids: idList
        })
      )
    )
    .do(async ctx => {
      let paginator = await limitService.listLimits({
        instance: ctx.instance,
        owner: ctx.input.owner,
        metrics: ctx.input.metrics,
        modes: ctx.input.modes,
        pools: ctx.input.pools,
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
        mode: v.optional(limitModeSchema),
        enforced: v.optional(v.boolean())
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
          mode: ctx.input.mode,
          enforced: ctx.input.enforced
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
