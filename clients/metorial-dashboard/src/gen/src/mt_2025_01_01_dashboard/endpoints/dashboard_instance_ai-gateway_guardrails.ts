import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceAiGatewayGuardrailsTestBody,
  mapDashboardInstanceAiGatewayGuardrailsTestOutput,
  type DashboardInstanceAiGatewayGuardrailsTestBody,
  type DashboardInstanceAiGatewayGuardrailsTestOutput
} from '../resources';

/**
 * @name AI Gateway Guardrails controller
 * @description Guardrails are checks the AI gateway runs on every request, which block, redact or flag personal data, credentials and terms you list. They are set in the AI gateway configuration and can be overridden per token.
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceAiGatewayGuardrailsEndpoint {
  constructor(private readonly _manager: MetorialEndpointManager<any>) {}

  // thin proxies so method bodies stay unchanged
  private _get(request: any) {
    return this._manager._get(request);
  }
  private _post(request: any) {
    return this._manager._post(request);
  }
  private _put(request: any) {
    return this._manager._put(request);
  }
  private _patch(request: any) {
    return this._manager._patch(request);
  }
  private _delete(request: any) {
    return this._manager._delete(request);
  }

  /**
   * @name Test AI gateway guardrails
   * @description Runs guardrails on a text and returns what they would do to a request containing it. Nothing is sent to a model or logged. Uses the instance's guardrails unless a policy is given.
   *
   * @param `instanceId` - string
   * @param `body` - DashboardInstanceAiGatewayGuardrailsTestBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayGuardrailsTestOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  test(
    instanceId: string,
    body: DashboardInstanceAiGatewayGuardrailsTestBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayGuardrailsTestOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/guardrails/test`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewayGuardrailsTestBody.transformTo(body),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceAiGatewayGuardrailsTestOutput
    );
  }
}
