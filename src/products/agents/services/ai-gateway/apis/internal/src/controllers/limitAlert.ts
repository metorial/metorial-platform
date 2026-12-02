import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import {
  instanceAlertRecipientService,
  limitAlertRecipientService,
  limitAlertService,
  limitAlertTriggerService
} from '@mtsrc/ai-gateway-module-alerts';
import { limitUsageService } from '@mtsrc/ai-gateway-module-limits';
import { gatewayLimitScopes } from '@mtsrc/ai-gateway-spec';
import {
  instanceAlertRecipientPresenter,
  limitAlertPresenter,
  limitAlertRecipientPresenter,
  limitAlertTriggerPresenter,
  pendingLimitAlertTriggerPresenter
} from '../presenters/limitAlert';
import { app, instanceApp, organizationApp } from './_app';

let thresholdsSchema = v.array(v.number({ modifiers: [v.integer()] }), {
  modifiers: [v.minLength(1), v.maxLength(5)]
});

let memberRefsSchema = v.array(v.string({ modifiers: [v.minLength(1)] }), {
  modifiers: [v.maxLength(50)]
});

let idList = v.optional(
  v.array(v.string({ modifiers: [v.minLength(1)] }), { modifiers: [v.maxLength(200)] })
);

let instanceInput = { organizationId: v.string(), instanceId: v.string() };

export let limitAlertController = app.controller({
  create: instanceApp
    .handler()
    .input(
      v.object({
        ...instanceInput,
        limitId: v.string({ modifiers: [v.minLength(1)] }),
        name: v.optional(
          v.nullable(v.string({ modifiers: [v.minLength(1), v.maxLength(100)] }))
        ),
        thresholds: thresholdsSchema,
        enabled: v.optional(v.boolean()),
        memberRefs: v.optional(memberRefsSchema),
        createdByRef: v.optional(v.string())
      })
    )
    .do(async ctx => {
      let alert = await limitAlertService.createLimitAlert({
        instance: ctx.instance,
        input: {
          limitId: ctx.input.limitId,
          name: ctx.input.name,
          thresholds: ctx.input.thresholds,
          enabled: ctx.input.enabled,
          memberRefs: ctx.input.memberRefs
        },
        createdByRef: ctx.input.createdByRef
      });

      let usage = await limitUsageService.read({
        instance: ctx.instance,
        limits: [alert.limit]
      });

      return limitAlertPresenter(alert, usage.limits.get(alert.limit.id) ?? null);
    }),

  get: instanceApp
    .handler()
    .input(v.object({ ...instanceInput, limitAlertId: v.string() }))
    .do(async ctx => {
      let alert = await limitAlertService.getLimitAlertById({
        instance: ctx.instance,
        limitAlertId: ctx.input.limitAlertId
      });

      let usage = await limitUsageService.read({
        instance: ctx.instance,
        limits: [alert.limit]
      });

      return limitAlertPresenter(alert, usage.limits.get(alert.limit.id) ?? null);
    }),

  list: instanceApp
    .handler()
    .input(
      Paginator.validate(
        v.object({
          ...instanceInput,
          scopes: v.optional(v.array(v.enumOf(gatewayLimitScopes))),
          limitIds: idList,
          tokenIds: idList,
          consumerRefs: idList,
          enabled: v.optional(v.boolean()),
          memberRefs: idList,
          ids: idList
        })
      )
    )
    .do(async ctx => {
      let paginator = await limitAlertService.listLimitAlerts({
        instance: ctx.instance,
        scopes: ctx.input.scopes,
        limitIds: ctx.input.limitIds,
        tokenIds: ctx.input.tokenIds,
        consumerRefs: ctx.input.consumerRefs,
        enabled: ctx.input.enabled,
        memberRefs: ctx.input.memberRefs,
        ids: ctx.input.ids
      });
      let list = await paginator.run(ctx.input);

      let usage = await limitUsageService.read({
        instance: ctx.instance,
        limits: list.items.map(alert => alert.limit)
      });

      return Paginator.presentLight(list, alert =>
        limitAlertPresenter(alert, usage.limits.get(alert.limit.id) ?? null)
      );
    }),

  update: instanceApp
    .handler()
    .input(
      v.object({
        ...instanceInput,
        limitAlertId: v.string(),
        name: v.optional(
          v.nullable(v.string({ modifiers: [v.minLength(1), v.maxLength(100)] }))
        ),
        thresholds: v.optional(thresholdsSchema),
        enabled: v.optional(v.boolean())
      })
    )
    .do(async ctx => {
      let existing = await limitAlertService.getLimitAlertById({
        instance: ctx.instance,
        limitAlertId: ctx.input.limitAlertId
      });

      let alert = await limitAlertService.updateLimitAlert({
        instance: ctx.instance,
        alert: existing,
        input: {
          name: ctx.input.name,
          thresholds: ctx.input.thresholds,
          enabled: ctx.input.enabled
        }
      });

      let usage = await limitUsageService.read({
        instance: ctx.instance,
        limits: [alert.limit]
      });

      return limitAlertPresenter(alert, usage.limits.get(alert.limit.id) ?? null);
    }),

  delete: instanceApp
    .handler()
    .input(v.object({ ...instanceInput, limitAlertId: v.string() }))
    .do(async ctx => {
      let existing = await limitAlertService.getLimitAlertById({
        instance: ctx.instance,
        limitAlertId: ctx.input.limitAlertId
      });

      let alert = await limitAlertService.deleteLimitAlert({
        instance: ctx.instance,
        alert: existing
      });

      return limitAlertPresenter(alert, null);
    })
});

export let limitAlertRecipientController = app.controller({
  create: instanceApp
    .handler()
    .input(
      v.object({
        ...instanceInput,
        limitAlertId: v.string(),
        memberRef: v.string({ modifiers: [v.minLength(1)] }),
        createdByRef: v.optional(v.string())
      })
    )
    .do(async ctx => {
      let alert = await limitAlertService.getLimitAlertById({
        instance: ctx.instance,
        limitAlertId: ctx.input.limitAlertId
      });

      let recipient = await limitAlertRecipientService.createLimitAlertRecipient({
        alert,
        memberRef: ctx.input.memberRef,
        createdByRef: ctx.input.createdByRef
      });

      return limitAlertRecipientPresenter(recipient);
    }),

  get: instanceApp
    .handler()
    .input(v.object({ ...instanceInput, recipientId: v.string() }))
    .do(async ctx =>
      limitAlertRecipientPresenter(
        await limitAlertRecipientService.getLimitAlertRecipientById({
          instance: ctx.instance,
          recipientId: ctx.input.recipientId
        })
      )
    ),

  list: instanceApp
    .handler()
    .input(
      Paginator.validate(
        v.object({
          ...instanceInput,
          ids: idList,
          limitAlertIds: idList,
          memberRefs: idList
        })
      )
    )
    .do(async ctx => {
      let paginator = await limitAlertRecipientService.listLimitAlertRecipients({
        instance: ctx.instance,
        ids: ctx.input.ids,
        alertIds: ctx.input.limitAlertIds,
        memberRefs: ctx.input.memberRefs
      });
      let list = await paginator.run(ctx.input);

      return Paginator.presentLight(list, limitAlertRecipientPresenter);
    }),

  delete: instanceApp
    .handler()
    .input(v.object({ ...instanceInput, recipientId: v.string() }))
    .do(async ctx => {
      let recipient = await limitAlertRecipientService.getLimitAlertRecipientById({
        instance: ctx.instance,
        recipientId: ctx.input.recipientId
      });

      await limitAlertRecipientService.deleteLimitAlertRecipient({ recipient });

      return limitAlertRecipientPresenter(recipient);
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
      object: 'ai_gateway#alert_member_removed',
      ...(await limitAlertRecipientService.removeMember({
        organization: ctx.organization,
        memberRef: ctx.input.memberRef
      }))
    }))
});

export let instanceAlertRecipientController = app.controller({
  create: instanceApp
    .handler()
    .input(
      v.object({
        ...instanceInput,
        memberRef: v.string({ modifiers: [v.minLength(1)] }),
        createdByRef: v.optional(v.string())
      })
    )
    .do(async ctx =>
      instanceAlertRecipientPresenter(
        await instanceAlertRecipientService.createInstanceAlertRecipient({
          instance: ctx.instance,
          memberRef: ctx.input.memberRef,
          createdByRef: ctx.input.createdByRef
        })
      )
    ),

  get: instanceApp
    .handler()
    .input(v.object({ ...instanceInput, recipientId: v.string() }))
    .do(async ctx =>
      instanceAlertRecipientPresenter(
        await instanceAlertRecipientService.getInstanceAlertRecipientById({
          instance: ctx.instance,
          recipientId: ctx.input.recipientId
        })
      )
    ),

  list: instanceApp
    .handler()
    .input(Paginator.validate(v.object({ ...instanceInput, ids: idList, memberRefs: idList })))
    .do(async ctx => {
      let paginator = await instanceAlertRecipientService.listInstanceAlertRecipients({
        instance: ctx.instance,
        ids: ctx.input.ids,
        memberRefs: ctx.input.memberRefs
      });
      let list = await paginator.run(ctx.input);

      return Paginator.presentLight(list, instanceAlertRecipientPresenter);
    }),

  delete: instanceApp
    .handler()
    .input(v.object({ ...instanceInput, recipientId: v.string() }))
    .do(async ctx => {
      let recipient = await instanceAlertRecipientService.getInstanceAlertRecipientById({
        instance: ctx.instance,
        recipientId: ctx.input.recipientId
      });

      await instanceAlertRecipientService.deleteInstanceAlertRecipient({ recipient });

      return instanceAlertRecipientPresenter(recipient);
    })
});

export let limitAlertTriggerController = app.controller({
  list: instanceApp
    .handler()
    .input(
      Paginator.validate(
        v.object({
          ...instanceInput,
          ids: idList,
          limitAlertIds: idList,
          delivered: v.optional(v.boolean()),
          from: v.optional(v.date()),
          to: v.optional(v.date())
        })
      )
    )
    .do(async ctx => {
      let paginator = await limitAlertTriggerService.listLimitAlertTriggers({
        instance: ctx.instance,
        ids: ctx.input.ids,
        alertIds: ctx.input.limitAlertIds,
        delivered: ctx.input.delivered,
        from: ctx.input.from,
        to: ctx.input.to
      });
      let list = await paginator.run(ctx.input);

      return Paginator.presentLight(list, limitAlertTriggerPresenter);
    }),

  pending: app
    .handler()
    .input(
      v.object({ limit: v.optional(v.number({ modifiers: [v.integer(), v.minValue(1)] })) })
    )
    .do(async ctx => {
      let triggers = await limitAlertTriggerService.listPending({
        limit: ctx.input.limit ?? 100
      });

      return triggers.map(pendingLimitAlertTriggerPresenter);
    }),

  markDelivered: app
    .handler()
    .input(
      v.object({
        triggerIds: v.array(v.string(), { modifiers: [v.maxLength(500)] }),
        error: v.optional(v.string()),
        recipientCount: v.optional(v.number({ modifiers: [v.integer(), v.minValue(0)] }))
      })
    )
    .do(async ctx => ({
      object: 'ai_gateway#limit_alert_triggers.delivered',
      ...(await limitAlertTriggerService.markDelivered({
        triggerIds: ctx.input.triggerIds,
        error: ctx.input.error,
        recipientCount: ctx.input.recipientCount
      }))
    }))
});
