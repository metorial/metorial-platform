import { routeDestinationTrafficThrough } from '@mtsrc/telemetry-export-destinations';
import { env } from './env';

routeDestinationTrafficThrough(env.service.TELEMETRY_EXPORT_UPSTREAM_PROXY_URL ?? null);
