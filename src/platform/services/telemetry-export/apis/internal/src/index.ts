import { apiMux } from '@lowerdeck/api-mux';
import { telemetryExportRpcApi } from './controllers';
import { telemetryExportHttpApi } from './http';

export { TelemetryExportRPC, type TelemetryExportClient } from './controllers';

export let telemetryExportApi = apiMux(
  [
    {
      methods: ['GET', 'OPTIONS'],
      endpoint: { path: '/ping', exact: true, fetch: telemetryExportHttpApi.fetch as any }
    }
  ],
  telemetryExportRpcApi
);
