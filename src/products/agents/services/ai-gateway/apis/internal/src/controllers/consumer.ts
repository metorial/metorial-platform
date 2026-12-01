import { v } from '@lowerdeck/validation';
import { consumerService } from '@mtsrc/ai-gateway-module-access';
import { consumerListItemPresenter, consumerPresenter } from '../presenters/consumer';
import { app, instanceApp } from './_app';

let refField = v.string({ modifiers: [v.minLength(1), v.maxLength(200)] });
let nameField = v.string({ modifiers: [v.maxLength(500)] });
let emailField = v.string({ modifiers: [v.maxLength(500)] });

export let consumerController = app.controller({
  upsert: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),
        ref: refField,
        parentRef: refField,
        name: nameField,
        email: emailField
      })
    )
    .do(async ctx =>
      consumerPresenter(
        await consumerService.upsertConsumer({
          instance: ctx.instance,
          input: {
            ref: ctx.input.ref,
            parentRef: ctx.input.parentRef,
            name: ctx.input.name,
            email: ctx.input.email
          }
        })
      )
    ),

  update: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),
        ref: refField,
        parentRef: refField,
        name: nameField,
        email: emailField
      })
    )
    .do(async ctx => ({
      object: 'ai_gateway#consumer.updated',
      ...(await consumerService.updateConsumer({
        instance: ctx.instance,
        input: {
          ref: ctx.input.ref,
          parentRef: ctx.input.parentRef,
          name: ctx.input.name,
          email: ctx.input.email
        }
      }))
    })),

  delete: instanceApp
    .handler()
    .input(v.object({ organizationId: v.string(), instanceId: v.string(), ref: refField }))
    .do(async ctx => ({
      object: 'ai_gateway#consumer.deleted',
      ...(await consumerService.deleteConsumerByRef({
        instance: ctx.instance,
        consumerRef: ctx.input.ref
      }))
    })),

  list: app
    .handler()
    .input(
      v.object({
        parentRef: v.optional(refField),
        cursor: v.optional(v.string()),
        limit: v.optional(
          v.number({ modifiers: [v.integer(), v.minValue(1), v.maxValue(500)] })
        )
      })
    )
    .do(async ctx => {
      let page = await consumerService.listConsumers({
        parentRef: ctx.input.parentRef,
        cursor: ctx.input.cursor,
        limit: ctx.input.limit
      });

      return {
        items: page.items.map(consumerListItemPresenter),
        nextCursor: page.nextCursor
      };
    })
});
