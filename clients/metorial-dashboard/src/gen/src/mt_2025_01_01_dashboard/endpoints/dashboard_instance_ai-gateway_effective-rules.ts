import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceAiGatewayEffectiveRulesGetOutput,
  mapDashboardInstanceAiGatewayEffectiveRulesGetQuery,
  type DashboardInstanceAiGatewayEffectiveRulesGetOutput,
  type DashboardInstanceAiGatewayEffectiveRulesGetQuery
} from '../resources';

/**
 * @name AI Gateway Effective Rules controller
 * @description The effective rules show what a token, a consumer or the whole instance ends up with after every ruleset that applies has been combined, and which ruleset decided each rule.
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceAiGatewayEffectiveRulesEndpoint {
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
   * @name Get AI gateway effective rules
   * @description Resolves the rulesets that apply to a token, a consumer or the instance, and returns the combined guardrails, caching, data handling and limits with the rulesets that decided them.
   *
   * @param `instanceId` - string
   * @param `query` - DashboardInstanceAiGatewayEffectiveRulesGetQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayEffectiveRulesGetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  get(
    instanceId: string,
    query?: DashboardInstanceAiGatewayEffectiveRulesGetQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayEffectiveRulesGetOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/effective-rules`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceAiGatewayEffectiveRulesGetQuery.transformTo(query)
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewayEffectiveRulesGetOutput
    );
  }
}
