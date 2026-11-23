import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import { spendAlertService } from '@mtsrc/ai-gateway-module-alerts';
import {
  pendingSpendAlertTriggerPresenter,
  spendAlertPresenter
} from '../presenters/spendAlert';
import { app, instanceApp, organizationApp } from './_app';

let spendAlertScopes = ['instance', 'token', 'consumer'] as const;

let thresholdsSchema = v.array(v.number({ modifiers: [v.integer()] }), {
  modifiers: [v.minLength(1), v.maxLength(5)]
});

let memberRefsSchema = v.array(v.string({ modifiers: [v.minLength(1)] }), {
  modifiers: [v.maxLength(50)]
});

let spendAlertInput = {
  organizationId: v.string(),
  instanceId: v.string(),
  spendAlertId: v.string()
};

export let spendAlertController = app.controller({
  create: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),

        scope: v.enumOf(spendAlertScopes),
        limitId: v.string({ modifiers: [v.minLength(1)] }),
        tokenId: v.optional(v.string()),
        consumerRef: v.optional(v.string()),

        thresholds: thresholdsSchema,
        notifyAdmins: v.optional(v.boolean()),
        memberRefs: v.optional(memberRefsSchema),
        enabled: v.optional(v.boolean())
      })
    )
    .do(async ctx => {
      let spendAlert = await spendAlertService.createSpendAlert({
        instance: ctx.instance,
        input: {
          scope: ctx.input.scope,
          limitId: ctx.input.limitId,
          tokenId: ctx.input.tokenId,
          consumerRef: ctx.input.consumerRef,
          thresholds: ctx.input.thresholds,
          notifyAdmins: ctx.input.notifyAdmins,
          memberRefs: ctx.input.memberRefs,
          enabled: ctx.input.enabled
        }
      });

      let usage = await spendAlertService.getLimitUsage({
        instance: ctx.instance,
        spendAlerts: [spendAlert]
      });

      return spendAlertPresenter(spendAlert, usage.get(spendAlert.id) ?? null);
    }),

  get: instanceApp
    .handler()
    .input(v.object(spendAlertInput))
    .do(async ctx => {
      let spendAlert = await spendAlertService.getSpendAlertById({
        instance: ctx.instance,
        spendAlertId: ctx.input.spendAlertId
      });

      let usage = await spendAlertService.getLimitUsage({
        instance: ctx.instance,
        spendAlerts: [spendAlert]
      });

      return spendAlertPresenter(spendAlert, usage.get(spendAlert.id) ?? null);
    }),

  list: instanceApp
    .handler()
    .input(
      Paginator.validate(
        v.object({
          organizationId: v.string(),
          instanceId: v.string(),
          scope: v.optional(v.enumOf(spendAlertScopes)),
          tokenId: v.optional(v.string()),
          consumerRef: v.optional(v.string())
        })
      )
    )
    .do(async ctx => {
      let paginator = await spendAlertService.listSpendAlerts({
        instance: ctx.instance,
        scope: ctx.input.scope,
        tokenId: ctx.input.tokenId,
        consumerRef: ctx.input.consumerRef
      });
      let list = await paginator.run(ctx.input);

      let usage = await spendAlertService.getLimitUsage({
        instance: ctx.instance,
        spendAlerts: list.items
      });

      return Paginator.presentLight(list, spendAlert =>
        spendAlertPresenter(spendAlert, usage.get(spendAlert.id) ?? null)
      );
    }),

  update: instanceApp
    .handler()
    .input(
      v.object({
        ...spendAlertInput,

        thresholds: v.optional(thresholdsSchema),
        notifyAdmins: v.optional(v.boolean()),
        memberRefs: v.optional(memberRefsSchema),
        enabled: v.optional(v.boolean())
      })
    )
    .do(async ctx => {
      let spendAlert = await spendAlertService.getSpendAlertById({
        instance: ctx.instance,
        spendAlertId: ctx.input.spendAlertId
      });

      let updated = await spendAlertService.updateSpendAlert({
        spendAlert,
        input: {
          thresholds: ctx.input.thresholds,
          notifyAdmins: ctx.input.notifyAdmins,
          memberRefs: ctx.input.memberRefs,
          enabled: ctx.input.enabled
        }
      });

      let usage = await spendAlertService.getLimitUsage({
        instance: ctx.instance,
        spendAlerts: [updated]
      });

      return spendAlertPresenter(updated, usage.get(updated.id) ?? null);
    }),

  delete: instanceApp
    .handler()
    .input(v.object(spendAlertInput))
    .do(async ctx => {
      let spendAlert = await spendAlertService.getSpendAlertById({
        instance: ctx.instance,
        spendAlertId: ctx.input.spendAlertId
      });

      await spendAlertService.deleteSpendAlert({ spendAlert });

      return spendAlertPresenter(spendAlert, null);
    }),

  removeMember: organizationApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        memberRef: v.string({ modifiers: [v.minLength(1)] })
      })
    )
    .do(async ctx => ({
      object: 'ai_gateway#spend_alert_member_removed',
      ...(await spendAlertService.removeMember({
        organization: ctx.organization,
        memberRef: ctx.input.memberRef
      }))
    })),

  pendingTriggers: app
    .handler()
    .input(
      v.object({ limit: v.optional(v.number({ modifiers: [v.integer(), v.minValue(1)] })) })
    )
    .do(async ctx => {
      let triggers = await spendAlertService.listPendingTriggers({
        limit: ctx.input.limit ?? 100
      });

      return triggers.map(pendingSpendAlertTriggerPresenter);
    }),

  markDelivered: app
    .handler()
    .input(
      v.object({
        triggerIds: v.array(v.string(), { modifiers: [v.maxLength(500)] }),
        error: v.optional(v.string())
      })
    )
    .do(async ctx => ({
      object: 'ai_gateway#spend_alert_triggers.delivered',
      ...(await spendAlertService.markTriggersDelivered({
        triggerIds: ctx.input.triggerIds,
        error: ctx.input.error
      }))
    }))
});
