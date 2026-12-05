import { v } from '@lowerdeck/validation';
import { destinationService, exportEventService } from '@mtsrc/telemetry-export-module-config';
import { destinationProviders, destinationStatuses } from '@mtsrc/telemetry-export-spec';
import { destinationPresenter, exportEventPresenter } from '../presenters';
import { destinationApp, organizationApp } from './_app';

let nameSchema = v.string({ modifiers: [v.minLength(1), v.maxLength(100)] });
let descriptionSchema = v.optional(v.nullable(v.string({ modifiers: [v.maxLength(500)] })));

export let destinationController = organizationApp.controller({
  list: organizationApp
    .handler()
    .input(v.object({ organizationId: v.string() }))
    .do(async ctx =>
      (await destinationService.listDestinations({ organization: ctx.organization })).map(
        destinationPresenter
      )
    ),

  get: destinationApp
    .handler()
    .input(v.object({ organizationId: v.string(), destinationId: v.string() }))
    .do(async ctx => destinationPresenter(ctx.destination)),

  create: organizationApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        provider: v.enumOf(destinationProviders),
        name: nameSchema,
        description: descriptionSchema,
        status: v.optional(v.enumOf(destinationStatuses)),
        config: v.record(v.any())
      })
    )
    .do(async ctx =>
      destinationPresenter(
        await destinationService.createDestination({
          organization: ctx.organization,
          input: ctx.input
        })
      )
    ),

  update: destinationApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        destinationId: v.string(),
        name: v.optional(nameSchema),
        description: descriptionSchema,
        status: v.optional(v.enumOf(destinationStatuses)),
        config: v.optional(v.record(v.any()))
      })
    )
    .do(async ctx =>
      destinationPresenter(
        await destinationService.updateDestination({
          organization: ctx.organization,
          destination: ctx.destination,
          input: {
            name: ctx.input.name,
            description: ctx.input.description,
            status: ctx.input.status,
            config: ctx.input.config
          }
        })
      )
    ),

  delete: destinationApp
    .handler()
    .input(v.object({ organizationId: v.string(), destinationId: v.string() }))
    .do(async ctx =>
      destinationPresenter(
        await destinationService.deleteDestination({
          organization: ctx.organization,
          destination: ctx.destination
        })
      )
    ),

  resume: destinationApp
    .handler()
    .input(v.object({ organizationId: v.string(), destinationId: v.string() }))
    .do(async ctx =>
      destinationPresenter(
        await destinationService.resumeDestination({
          organization: ctx.organization,
          destination: ctx.destination
        })
      )
    ),

  test: destinationApp
    .handler()
    .input(v.object({ organizationId: v.string(), destinationId: v.string() }))
    .do(
      async ctx =>
        await destinationService.testDestination({
          organization: ctx.organization,
          destination: ctx.destination
        })
    ),

  listEvents: destinationApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        destinationId: v.string(),
        limit: v.optional(
          v.number({ modifiers: [v.integer(), v.minValue(1), v.maxValue(100)] })
        ),
        before: v.optional(v.string())
      })
    )
    .do(async ctx =>
      (
        await exportEventService.listForDestination({
          destination: ctx.destination,
          limit: ctx.input.limit,
          before: ctx.input.before
        })
      ).map(exportEventPresenter)
    )
});
