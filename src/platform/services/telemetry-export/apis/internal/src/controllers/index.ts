import { apiMux } from '@lowerdeck/api-mux';
import { createServer, rpcMux, type InferClient } from '@lowerdeck/rpc-server';
import { app } from './_app';
import { destinationController } from './destination';
import { ingestController } from './ingest';
import { migrationController } from './migration';
import { scopeController } from './scope';
import { sourceController } from './source';

export let rootController = app.controller({
  scope: scopeController,
  destination: destinationController,
  source: sourceController,
  ingest: ingestController,
  migration: migrationController
});

export let TelemetryExportRPC = createServer({})(rootController);

export let telemetryExportRpcApi = apiMux([
  { endpoint: rpcMux({ path: '/metorial-telemetry-export' }, [TelemetryExportRPC]) }
]);

export type TelemetryExportClient = InferClient<typeof rootController>;
