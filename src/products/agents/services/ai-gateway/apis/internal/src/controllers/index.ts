import { apiMux } from '@lowerdeck/api-mux';
import { createServer, rpcMux, type InferClient } from '@lowerdeck/rpc-server';
import { app } from './_app';
import { billingController } from './billing';
import { catalogController } from './catalog';
import { consumerController } from './consumer';
import { exportController } from './export';
import { gatewayTokenController } from './gatewayToken';
import { guardrailController } from './guardrail';
import { inferenceLogController } from './inferenceLog';
import {
  instanceAlertRecipientController,
  limitAlertController,
  limitAlertRecipientController,
  limitAlertTriggerController
} from './limitAlert';
import { limitController, limitsController } from './limits';
import { logDrainController } from './logDrain';
import { modelAccessController } from './modelAccess';
import { platformLimitController } from './platformLimit';
import { providerConnectionController } from './providerConnection';
import { responseCacheController } from './responseCache';
import { routingController } from './routing';
import {
  consumerGroupController,
  rulesetAssignmentController,
  rulesetController
} from './ruleset';
import { instanceController, organizationController, projectController } from './scope';
import { virtualModelController } from './virtualModel';

export let rootController = app.controller({
  organization: organizationController,
  project: projectController,
  instance: instanceController,
  consumer: consumerController,
  gatewayToken: gatewayTokenController,
  providerConnection: providerConnectionController,
  routing: routingController,
  virtualModel: virtualModelController,
  catalog: catalogController,
  inferenceLog: inferenceLogController,
  platformLimit: platformLimitController,
  limits: limitsController,
  limit: limitController,
  ruleset: rulesetController,
  rulesetAssignment: rulesetAssignmentController,
  consumerGroup: consumerGroupController,
  limitAlert: limitAlertController,
  limitAlertRecipient: limitAlertRecipientController,
  instanceAlertRecipient: instanceAlertRecipientController,
  limitAlertTrigger: limitAlertTriggerController,
  billing: billingController,
  logDrain: logDrainController,
  export: exportController,
  responseCache: responseCacheController,
  guardrail: guardrailController,
  modelAccess: modelAccessController
});

export let AiGatewayRPC = createServer({})(rootController);
export let aiGatewayRpcApi = apiMux([
  { endpoint: rpcMux({ path: '/metorial-ai-gateway' }, [AiGatewayRPC]) }
]);

export type AiGatewayClient = InferClient<typeof rootController>;
