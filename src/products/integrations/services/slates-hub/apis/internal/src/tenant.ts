import { v } from '@lowerdeck/validation';
import { tenantPresenter } from '@mtsrc/slates-hub-presenters';
import { tenantDeletionService } from '@mtsrc/slates-hub-module-tenant-purge/tenantDeletion';
import { tenantService } from '@mtsrc/slates-hub-module-tenants/tenant';
import { app } from './_app';

export let tenantApp = app.use(async ctx => {
  let tenantId = ctx.body.tenantId;
  if (!tenantId) throw new Error('Tenant ID is required');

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
        collectErrors: v.optional(v.boolean()),
        storeToolCallAttachments: v.optional(v.boolean()),
        disableCallbacks: v.optional(v.boolean())
      })
    )
    .do(async ctx => {
      let tenant = await tenantService.upsertTenant({
        input: {
          name: ctx.input.name,
          identifier: ctx.input.identifier,
          logRetentionInDays: ctx.input.logRetentionInDays,
          storeContent: ctx.input.storeContent,
          collectErrors: ctx.input.collectErrors,
          storeToolCallAttachments: ctx.input.storeToolCallAttachments,
          disableCallbacks: ctx.input.disableCallbacks
        }
      });
      return tenantPresenter(tenant);
    }),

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
    .do(async ctx => tenantDeletionService.deleteTenant(ctx.input)),

  get: tenantApp
    .handler()
    .input(
      v.object({
        tenantId: v.string()
      })
    )
    .do(async ctx => tenantPresenter(ctx.tenant))
});
