import { v } from '@lowerdeck/validation';
import { defineSettings, setting } from '@metorial/settings';
import { redisUrl } from '@metorial/shared-settings';

let serviceSettings = defineSettings({
  service: {
    REDIS_URL: redisUrl
  }
});

let pipelineSettings = defineSettings('pipeline', {
  chunkRetentionHours: setting(v.number({ modifiers: [v.integer(), v.minValue(1)] }), {
    env: 'TELEMETRY_EXPORT_CHUNK_RETENTION_HOURS',
    audience: 'deployment',
    default: 72,
    description:
      'How long pushed records are kept for destinations that have not received them yet. A destination that falls further behind skips the gap.'
  })
});

export let env = { ...serviceSettings, pipeline: pipelineSettings };
