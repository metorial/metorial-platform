import { isServiceError, preconditionFailedError, ServiceError } from '@lowerdeck/error';
import { createTelemetryExportClient } from '@mtsrc/telemetry-export-client-internal';
import { telemetryExportSettings } from '../env';

export type TelemetryExport = ReturnType<typeof createTelemetryExportClient>;

type Output<F extends (...args: any[]) => any> = Awaited<ReturnType<F>>;

export type TelemetryExportDestination = Output<TelemetryExport['destination']['get']>;

export type TelemetryExportSource = Output<TelemetryExport['source']['get']>;

export type TelemetryExportTarget = Output<TelemetryExport['source']['listTargets']>[number];

export type TelemetryExportEvent = Output<
  TelemetryExport['destination']['listEvents']
>[number];

export type TelemetryExportPushResult = Output<TelemetryExport['ingest']['push']>;

let client: TelemetryExport | undefined;

export let isTelemetryExportEnabled = () => !!telemetryExportSettings.apiUrl;

export let getTelemetryExport = () => {
  let endpoint = telemetryExportSettings.apiUrl;
  if (!endpoint) return null;

  client ??= createTelemetryExportClient({ endpoint });

  return client;
};

export let requireTelemetryExport = () => {
  let telemetryExport = getTelemetryExport();
  if (!telemetryExport) {
    throw new ServiceError(
      preconditionFailedError({ message: 'Telemetry export is not configured.' })
    );
  }

  return telemetryExport;
};

export let ignoreNotFound = async <T>(promise: Promise<T>) => {
  try {
    return await promise;
  } catch (error) {
    if (isServiceError(error) && error.data.status == 404) return null;
    throw error;
  }
};
