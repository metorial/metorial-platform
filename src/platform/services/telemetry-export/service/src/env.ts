import { v } from '@lowerdeck/validation';
import { defineSettings } from '@metorial/settings';
import { redisUrl } from '@metorial/shared-settings';

export let env = defineSettings({
  service: {
    TELEMETRY_EXPORT_API_PORT: v.number(),
    TELEMETRY_EXPORT_HEALTH_PORT: v.number(),
    DATABASE_URL: v.string(),
    REDIS_URL: redisUrl,
    TELEMETRY_EXPORT_UPSTREAM_PROXY_URL: v.optional(v.string())
  }
});
