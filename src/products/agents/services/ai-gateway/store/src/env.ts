import { v } from '@lowerdeck/validation';
import { defineSettings, setting } from '@metorial/settings';
import { objectStorageUrl } from '@metorial/shared-settings';

let storeSettings = defineSettings('store', {
  mongoUrl: setting(v.optional(v.string()), {
    env: 'AI_GATEWAY_MONGO_URL',
    audience: 'deployment',
    secret: true,
    description:
      'MongoDB (DocumentDB in production) database that stores inference logs, logged content and connection checks.'
  }),

  contentBucket: setting(v.string(), {
    env: 'AI_GATEWAY_CONTENT_BUCKET',
    audience: 'deployment',
    default: 'ai-gateway-inference-content',
    description:
      'Object storage bucket for logged prompts and completions too large to store inline.'
  })
});

let storageSettings = defineSettings({
  storage: {
    OBJECT_STORAGE_URL: objectStorageUrl
  }
});

export let env = {
  store: storeSettings,
  ...storageSettings
};
