import { v } from '@lowerdeck/validation';
import { consumerLimitsService } from '@mtsrc/ai-gateway-module-access';
import { limitUsageService } from '@mtsrc/ai-gateway-module-limits';
import { gatewayLimitsSchema } from '@mtsrc/ai-gateway-spec';
import { consumerLimitsPresenter, limitUsageReadPresenter } from '../presenters/limits';
import { app, instanceApp } from './_app';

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
        tokenIds: idList,
        consumerRefs: idList
      })
    )
    .do(async ctx =>
      limitUsageReadPresenter(
        await limitUsageService.readForIds({
          instance: ctx.instance,
          tokenIds: ctx.input.tokenIds,
          consumerRefs: ctx.input.consumerRefs
        })
      )
    )
});

export let consumerLimitsController = app.controller({
  get: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),
        consumerRef: v.string({ modifiers: [v.minLength(1)] })
      })
    )
    .do(async ctx =>
      consumerLimitsPresenter(
        await consumerLimitsService.getConsumerLimits({
          instance: ctx.instance,
          consumerRef: ctx.input.consumerRef
        })
      )
    ),

  set: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),
        consumerRef: v.string({ modifiers: [v.minLength(1)] }),
        limits: gatewayLimitsSchema
      })
    )
    .do(async ctx =>
      consumerLimitsPresenter(
        await consumerLimitsService.setConsumerLimits({
          instance: ctx.instance,
          consumerRef: ctx.input.consumerRef,
          limits: ctx.input.limits
        })
      )
    )
});
