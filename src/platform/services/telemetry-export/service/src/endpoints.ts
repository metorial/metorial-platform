import { withTracingSuppressed } from '@lowerdeck/telemetry';
import { telemetryExportApi } from '@mtsrc/telemetry-export-api-internal';
import { db } from '@mtsrc/telemetry-export-db';
import { RedisClient } from 'bun';
import { env } from './env';

let apiServer = Bun.serve({
  fetch: telemetryExportApi,
  port: env.service.TELEMETRY_EXPORT_API_PORT,
  maxRequestBodySize: 32 * 1024 * 1024
});

console.log(`Telemetry export API running on http://localhost:${apiServer.port}`);

let redis = new RedisClient(env.service.REDIS_URL?.replace('rediss://', 'redis://'), {
  tls: env.service.REDIS_URL?.startsWith('rediss://')
});

if (process.env.NODE_ENV === 'production') {
  Bun.serve({
    fetch: async _ =>
      withTracingSuppressed(async () => {
        try {
          await db.organization.count();
          await redis.ping();

          return new Response('OK');
        } catch (error) {
          console.error(error);
          return new Response('Service Unavailable', { status: 503 });
        }
      }),
    port: env.service.TELEMETRY_EXPORT_HEALTH_PORT
  });
}
