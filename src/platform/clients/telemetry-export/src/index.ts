import { createClient } from '@lowerdeck/rpc-client';
import type { TelemetryExportClient } from '../../../services/telemetry-export/apis/internal/src/controllers';

type ClientOpts = Parameters<typeof createClient>[0];

export type { TelemetryExportClient };

export let createTelemetryExportClient = (o: ClientOpts): TelemetryExportClient =>
  createClient<TelemetryExportClient>(o);
