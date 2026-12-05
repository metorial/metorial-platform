import { v } from '@lowerdeck/validation';
import { defineSettings, setting } from '@metorial/settings';
import { redisUrl, serviceUrl } from '@metorial/shared-settings';

export let env = defineSettings({
  service: {
    REDIS_URL: redisUrl
  },

  nebula: {
    NEBULA_API_URL: serviceUrl('nebula'),
    NEBULA_CONSUMER_TOKEN: setting(v.string(), {
      audience: 'deployment',
      secret: true,
      description: 'Consumer token the gateway uses to store log drain secrets in Nebula.'
    })
  }
});
