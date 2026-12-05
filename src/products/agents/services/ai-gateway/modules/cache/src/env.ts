import { v } from '@lowerdeck/validation';
import { defineSettings, setting } from '@metorial/settings';
import { redisUrl } from '@metorial/shared-settings';

export let env = defineSettings({
  service: {
    REDIS_URL: redisUrl,
    OBJECT_STORAGE_URL: setting(v.optional(v.string()), {
      env: 'OBJECT_STORAGE_URL',
      audience: 'deployment',
      description: 'Object storage connection URL for gateway responses.'
    }),
    AI_GATEWAY_RESPONSE_CACHE_BUCKET: setting(v.string(), {
      env: 'AI_GATEWAY_RESPONSE_CACHE_BUCKET',
      audience: 'deployment',
      default: 'ai-gateway-response-cache',
      description: 'Object storage bucket for cached gateway responses.'
    })
  }
});
