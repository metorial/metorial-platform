import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceAiGatewayCustomRulesGetOutput,
  mapDashboardInstanceAiGatewayCustomRulesGetQuery,
  mapDashboardInstanceAiGatewayCustomRulesUpdateBody,
  mapDashboardInstanceAiGatewayCustomRulesUpdateOutput,
  type DashboardInstanceAiGatewayCustomRulesGetOutput,
  type DashboardInstanceAiGatewayCustomRulesGetQuery,
  type DashboardInstanceAiGatewayCustomRulesUpdateBody,
  type DashboardInstanceAiGatewayCustomRulesUpdateOutput
} from '../resources';

/**
 * @name AI Gateway Custom Rules controller
 * @description Every token and consumer can carry custom rules of its own, and the instance has global rules. They are rulesets that are created the first time you set a rule and cannot be assigned to anyone else.
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceAiGatewayCustomRulesEndpoint {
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
   * @name List AI gateway custom rules
   * @description Returns the custom ruleset of the global rules, a token or a consumer as a list that is empty until a rule has been set.
   *
   * @param `instanceId` - string
   * @param `query` - DashboardInstanceAiGatewayCustomRulesGetQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayCustomRulesGetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  get(
    instanceId: string,
    query?: DashboardInstanceAiGatewayCustomRulesGetQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayCustomRulesGetOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/custom-rules`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceAiGatewayCustomRulesGetQuery.transformTo(query)
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewayCustomRulesGetOutput
    );
  }

  /**
   * @name Update AI gateway custom rules
   * @description Sets the rules of the global ruleset, a token or a consumer, creating the ruleset on first use. Each section of `config` you send replaces that section.
   *
   * @param `instanceId` - string
   * @param `body` - DashboardInstanceAiGatewayCustomRulesUpdateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayCustomRulesUpdateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  update(
    instanceId: string,
    body: DashboardInstanceAiGatewayCustomRulesUpdateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayCustomRulesUpdateOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/custom-rules`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewayCustomRulesUpdateBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._put(request).transform(
      mapDashboardInstanceAiGatewayCustomRulesUpdateOutput
    );
  }
}
