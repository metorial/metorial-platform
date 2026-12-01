import { v } from '@lowerdeck/validation';
import { tenantPresenter } from '@mtsrc/mcp-runtime-presenters';
import { tenantService } from '@mtsrc/mcp-runtime-module-tenants';
import { app } from './_app';

export let tenantApp = app.use(async ctx => {
  let tenantId = ctx.body.tenantId;
  if (!tenantId) throw new Error('tenantId is required');

  let tenant = await tenantService.getTenantById({ id: tenantId });

  return { tenant };
});

export let tenantOptionalApp = app.use(async ctx => {
  let tenantId = ctx.body.tenantId;
  if (!tenantId) return { tenant: undefined };

  let tenant = await tenantService.getTenantById({ id: tenantId });
  return { tenant };
});

export let tenantController = app.controller({
  upsert: app
    .handler()
    .input(
      v.object({
        name: v.string(),
        identifier: v.string(),
        logRetentionInDays: v.optional(v.number()),
        storeContent: v.optional(v.boolean()),
        collectErrors: v.optional(v.boolean())
      })
    )
    .do(async ctx => {
      let tenant = await tenantService.upsertTenant({
        input: {
          name: ctx.input.name,
          identifier: ctx.input.identifier,
          logRetentionInDays: ctx.input.logRetentionInDays,
          storeContent: ctx.input.storeContent,
          collectErrors: ctx.input.collectErrors
        }
      });
      return tenantPresenter(tenant);
    }),

  getOAuthCallbackSettings: app
    .handler()
    .input(v.object({ identifier: v.string() }))
    .do(ctx => tenantService.getOAuthCallbackSettings(ctx.input)),

  updateOAuthCallbackSettings: tenantApp
    .handler()
    .input(v.object({ tenantId: v.string(), callbackUrlOverride: v.nullable(v.string()) }))
    .do(ctx =>
      tenantService.updateOAuthCallbackSettings({
        tenant: ctx.tenant,
        callbackUrlOverride: ctx.input.callbackUrlOverride
      })
    ),

  suspend: app
    .handler()
    .input(v.object({ tenantId: v.string() }))
    .do(async ctx => tenantPresenter(await tenantService.suspendTenant(ctx.input))),

  resume: app
    .handler()
    .input(v.object({ tenantId: v.string() }))
    .do(async ctx => tenantPresenter(await tenantService.resumeTenant(ctx.input))),

  delete: app
    .handler()
    .input(v.object({ tenantId: v.string() }))
    .do(async ctx => tenantService.deleteTenant(ctx.input)),

  get: tenantApp
    .handler()
    .input(
      v.object({
        tenantId: v.string()
      })
    )
    .do(async ctx => tenantPresenter(ctx.tenant))
});
