import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceAiGatewayModelAccessEvaluateOutput,
  mapDashboardInstanceAiGatewayModelAccessEvaluateQuery,
  mapDashboardInstanceAiGatewayModelAccessGetPolicyOutput,
  mapDashboardInstanceAiGatewayModelAccessGetPolicyQuery,
  mapDashboardInstanceAiGatewayModelAccessSearchTargetsOutput,
  mapDashboardInstanceAiGatewayModelAccessSearchTargetsQuery,
  mapDashboardInstanceAiGatewayModelAccessUpdatePolicyBody,
  mapDashboardInstanceAiGatewayModelAccessUpdatePolicyOutput,
  type DashboardInstanceAiGatewayModelAccessEvaluateOutput,
  type DashboardInstanceAiGatewayModelAccessEvaluateQuery,
  type DashboardInstanceAiGatewayModelAccessGetPolicyOutput,
  type DashboardInstanceAiGatewayModelAccessGetPolicyQuery,
  type DashboardInstanceAiGatewayModelAccessSearchTargetsOutput,
  type DashboardInstanceAiGatewayModelAccessSearchTargetsQuery,
  type DashboardInstanceAiGatewayModelAccessUpdatePolicyBody,
  type DashboardInstanceAiGatewayModelAccessUpdatePolicyOutput
} from '../resources';

/**
 * @name AI Gateway Model Access controller
 * @description Model access decides which models and providers the AI gateway lets requests use. Each ruleset has a policy with defaults for models and providers, and rules that allow or block a lab, model family, model, virtual model or provider. The most specific matching rule decides, and every ruleset that applies to a request has to allow it, unless a closer one overrides it.
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceAiGatewayModelAccessEndpoint {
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
   * @name Get AI gateway model access policy
   * @description Retrieves the model and provider defaults of one owner. Owners without rules or changed defaults allow everything.
   *
   * @param `instanceId` - string
   * @param `query` - DashboardInstanceAiGatewayModelAccessGetPolicyQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayModelAccessGetPolicyOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  getPolicy(
    instanceId: string,
    query?: DashboardInstanceAiGatewayModelAccessGetPolicyQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayModelAccessGetPolicyOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/model-access/policy`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceAiGatewayModelAccessGetPolicyQuery.transformTo(
            query
          )
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewayModelAccessGetPolicyOutput
    );
  }

  /**
   * @name Update AI gateway model access policy
   * @description Updates the model and provider defaults of one owner. Omitted defaults keep their current value. Changes apply to new requests within seconds.
   *
   * @param `instanceId` - string
   * @param `body` - DashboardInstanceAiGatewayModelAccessUpdatePolicyBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayModelAccessUpdatePolicyOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  updatePolicy(
    instanceId: string,
    body: DashboardInstanceAiGatewayModelAccessUpdatePolicyBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayModelAccessUpdatePolicyOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/model-access/policy`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewayModelAccessUpdatePolicyBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._patch(request).transform(
      mapDashboardInstanceAiGatewayModelAccessUpdatePolicyOutput
    );
  }

  /**
   * @name Search AI gateway model access targets
   * @description Searches the model catalog for labs, model families, models and providers that rules can target.
   *
   * @param `instanceId` - string
   * @param `query` - DashboardInstanceAiGatewayModelAccessSearchTargetsQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayModelAccessSearchTargetsOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  searchTargets(
    instanceId: string,
    query?: DashboardInstanceAiGatewayModelAccessSearchTargetsQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayModelAccessSearchTargetsOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/model-access/targets`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceAiGatewayModelAccessSearchTargetsQuery.transformTo(
            query
          )
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewayModelAccessSearchTargetsOutput
    );
  }

  /**
   * @name Evaluate AI gateway model access
   * @description Shows whether a token may use a model, how each policy decided, and which of the model’s providers it may reach. Nothing is sent to a provider.
   *
   * @param `instanceId` - string
   * @param `query` - DashboardInstanceAiGatewayModelAccessEvaluateQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayModelAccessEvaluateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  evaluate(
    instanceId: string,
    query?: DashboardInstanceAiGatewayModelAccessEvaluateQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayModelAccessEvaluateOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/model-access/evaluate`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceAiGatewayModelAccessEvaluateQuery.transformTo(
            query
          )
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewayModelAccessEvaluateOutput
    );
  }
}
