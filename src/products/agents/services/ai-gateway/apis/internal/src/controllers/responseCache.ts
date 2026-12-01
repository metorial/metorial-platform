import { v } from '@lowerdeck/validation';
import { responseCacheService } from '@mtsrc/ai-gateway-module-cache';
import { app, instanceApp } from './_app';

export let responseCacheController = app.controller({
  purge: instanceApp
    .handler()
    .input(
      v.object({
        organizationId: v.string(),
        instanceId: v.string(),
        tokenId: v.optional(v.string())
      })
    )
    .do(async ctx => ({
      object: 'ai_gateway#response_cache.purged',
      ...(await responseCacheService.purge({
        instance: ctx.instance,
        tokenId: ctx.input.tokenId
      }))
    }))
});
