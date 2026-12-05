import { v } from '@lowerdeck/validation';
import { scopeService } from '@mtsrc/telemetry-export-module-scope';
import { instancePresenter, organizationPresenter, projectPresenter } from '../presenters';
import { app, organizationApp } from './_app';

let nameSchema = v.optional(v.nullable(v.string()));

export let scopeController = app.controller({
  upsertOrganization: app
    .handler()
    .input(v.object({ ref: v.string({ modifiers: [v.minLength(1)] }), name: nameSchema }))
    .do(async ctx => organizationPresenter(await scopeService.upsertOrganization(ctx.input))),

  upsertProject: organizationApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        ref: v.string({ modifiers: [v.minLength(1)] }),
        name: nameSchema
      })
    )
    .do(async ctx =>
      projectPresenter(
        await scopeService.upsertProject({
          organization: ctx.organization,
          ref: ctx.input.ref,
          name: ctx.input.name
        })
      )
    ),

  upsertInstance: organizationApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        projectRef: v.string(),
        ref: v.string({ modifiers: [v.minLength(1)] }),
        name: nameSchema
      })
    )
    .do(async ctx =>
      instancePresenter(
        await scopeService.upsertInstance({
          organization: ctx.organization,
          projectRef: ctx.input.projectRef,
          ref: ctx.input.ref,
          name: ctx.input.name
        })
      )
    ),

  archiveOrganization: organizationApp
    .handler()
    .input(v.object({ organizationId: v.string() }))
    .do(async ctx =>
      organizationPresenter(
        await scopeService.archiveOrganization({ organization: ctx.organization })
      )
    ),

  archiveProject: organizationApp
    .handler()
    .input(v.object({ organizationId: v.string(), projectId: v.string() }))
    .do(async ctx =>
      projectPresenter(
        await scopeService.archiveProject({
          organization: ctx.organization,
          projectId: ctx.input.projectId
        })
      )
    ),

  archiveInstance: organizationApp
    .handler()
    .input(v.object({ organizationId: v.string(), instanceId: v.string() }))
    .do(async ctx =>
      instancePresenter(
        await scopeService.archiveInstance({
          organization: ctx.organization,
          instanceId: ctx.input.instanceId
        })
      )
    )
});
