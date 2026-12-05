import { v } from '@lowerdeck/validation';
import { defineSettings, setting } from '@metorial/settings';
import { redisUrl } from '@metorial/shared-settings';

let serviceSettings = defineSettings({
  service: {
    REDIS_URL: redisUrl
  }
});

let storageSettings = defineSettings({
  storage: {
    OBJECT_STORAGE_URL: setting(v.optional(v.string()), {
      env: 'OBJECT_STORAGE_URL',
      audience: 'deployment',
      description: 'Object storage connection URL. Exports are unavailable without it.'
    })
  }
});

let exportSettings = defineSettings('exports', {
  bucket: setting(v.string(), {
    env: 'AI_GATEWAY_EXPORT_BUCKET',
    audience: 'deployment',
    default: 'ai-gateway-exports',
    description: 'Object storage bucket that AI gateway exports are written to.'
  })
});

export let env = {
  ...serviceSettings,
  ...storageSettings,
  exports: exportSettings
};
