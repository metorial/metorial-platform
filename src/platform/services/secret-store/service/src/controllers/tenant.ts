import { v } from '@lowerdeck/validation';
import { tenantPresenter } from '../presenters';
import { tenantService } from '../services';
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
        keyReuseTimeSeconds: v.optional(v.number())
      })
    )
    .do(async ctx => {
      let tenant = await tenantService.upsertTenant({
        input: {
          name: ctx.input.name,
          identifier: ctx.input.identifier,
          keyReuseTimeSeconds: ctx.input.keyReuseTimeSeconds
        }
      });
      return tenantPresenter(tenant);
    }),

  delete: app
    .handler()
    .input(
      v.object({
        tenantId: v.string()
      })
    )
    .do(async ctx => await tenantService.deleteTenant({ tenantId: ctx.input.tenantId })),

  get: tenantApp
    .handler()
    .input(
      v.object({
        tenantId: v.string()
      })
    )
    .do(async ctx => tenantPresenter(ctx.tenant))
});
