import { v } from '@lowerdeck/validation';
import { defineSettings, setting } from '@metorial/settings';
import { serviceUrl } from '@metorial/shared-settings';

export let env = defineSettings({
  nebula: {
    NEBULA_API_URL: serviceUrl('nebula'),
    NEBULA_CONSUMER_TOKEN: setting(v.string(), {
      audience: 'deployment',
      secret: true,
      description:
        'Consumer token telemetry export uses to store destination credentials in Nebula.'
    })
  }
});
