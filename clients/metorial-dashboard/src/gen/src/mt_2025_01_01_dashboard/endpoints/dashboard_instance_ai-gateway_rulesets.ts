import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceAiGatewayRulesetsCreateBody,
  mapDashboardInstanceAiGatewayRulesetsCreateOutput,
  mapDashboardInstanceAiGatewayRulesetsDeleteOutput,
  mapDashboardInstanceAiGatewayRulesetsGetOutput,
  mapDashboardInstanceAiGatewayRulesetsListOutput,
  mapDashboardInstanceAiGatewayRulesetsListQuery,
  mapDashboardInstanceAiGatewayRulesetsReorderBody,
  mapDashboardInstanceAiGatewayRulesetsReorderOutput,
  mapDashboardInstanceAiGatewayRulesetsUpdateBody,
  mapDashboardInstanceAiGatewayRulesetsUpdateOutput,
  type DashboardInstanceAiGatewayRulesetsCreateBody,
  type DashboardInstanceAiGatewayRulesetsCreateOutput,
  type DashboardInstanceAiGatewayRulesetsDeleteOutput,
  type DashboardInstanceAiGatewayRulesetsGetOutput,
  type DashboardInstanceAiGatewayRulesetsListOutput,
  type DashboardInstanceAiGatewayRulesetsListQuery,
  type DashboardInstanceAiGatewayRulesetsReorderBody,
  type DashboardInstanceAiGatewayRulesetsReorderOutput,
  type DashboardInstanceAiGatewayRulesetsUpdateBody,
  type DashboardInstanceAiGatewayRulesetsUpdateOutput
} from '../resources';

/**
 * @name AI Gateway Rulesets controller
 * @description A ruleset bundles guardrails, caching, data handling, limits and model access. Shared rulesets are assigned to consumers, consumer groups and tokens. When a request is made, the rules of the token, its consumer, their groups and the global ruleset are combined, with rules closer to the token winning unless a ruleset enforces them.
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceAiGatewayRulesetsEndpoint {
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
   * @name List AI gateway rulesets
   * @description Returns a paginated list of shared rulesets in priority order, with the global ruleset first if it exists. The custom rules of tokens and consumers are listed with the custom rules endpoints.
   *
   * @param `instanceId` - string
   * @param `query` - DashboardInstanceAiGatewayRulesetsListQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayRulesetsListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    instanceId: string,
    query?: DashboardInstanceAiGatewayRulesetsListQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayRulesetsListOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/rulesets`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceAiGatewayRulesetsListQuery.transformTo(query)
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewayRulesetsListOutput
    );
  }

  /**
   * @name Get AI gateway ruleset
   * @description Retrieves a ruleset with its rules and the number of limits and assignments.
   *
   * @param `instanceId` - string
   * @param `rulesetId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayRulesetsGetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  get(
    instanceId: string,
    rulesetId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayRulesetsGetOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/rulesets/${encodeURIComponent(rulesetId)}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewayRulesetsGetOutput
    );
  }

  /**
   * @name Create AI gateway ruleset
   * @description Creates a shared ruleset. It does nothing until you assign it to consumers, groups or tokens. Add limits and model access rules with their endpoints, using the ruleset ID.
   *
   * @param `instanceId` - string
   * @param `body` - DashboardInstanceAiGatewayRulesetsCreateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayRulesetsCreateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  create(
    instanceId: string,
    body: DashboardInstanceAiGatewayRulesetsCreateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayRulesetsCreateOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/rulesets`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewayRulesetsCreateBody.transformTo(body),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceAiGatewayRulesetsCreateOutput
    );
  }

  /**
   * @name Update AI gateway ruleset
   * @description Updates the name, description or rules of a ruleset. Each section of `config` you send replaces that section. Changes apply to new requests within seconds.
   *
   * @param `instanceId` - string
   * @param `rulesetId` - string
   * @param `body` - DashboardInstanceAiGatewayRulesetsUpdateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayRulesetsUpdateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  update(
    instanceId: string,
    rulesetId: string,
    body: DashboardInstanceAiGatewayRulesetsUpdateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayRulesetsUpdateOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/rulesets/${encodeURIComponent(rulesetId)}`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewayRulesetsUpdateBody.transformTo(body),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._patch(request).transform(
      mapDashboardInstanceAiGatewayRulesetsUpdateOutput
    );
  }

  /**
   * @name Delete AI gateway ruleset
   * @description Deletes a ruleset together with its limits, model access rules and assignments. Requests that relied on it fall back to the remaining rulesets.
   *
   * @param `instanceId` - string
   * @param `rulesetId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayRulesetsDeleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  delete(
    instanceId: string,
    rulesetId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayRulesetsDeleteOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/rulesets/${encodeURIComponent(rulesetId)}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._delete(request).transform(
      mapDashboardInstanceAiGatewayRulesetsDeleteOutput
    );
  }

  /**
   * @name Reorder AI gateway ruleset
   * @description Moves a shared ruleset in the priority order. When two shared rulesets assigned to the same subject disagree, the one listed first wins. Pass the ruleset to place it before or after.
   *
   * @param `instanceId` - string
   * @param `rulesetId` - string
   * @param `body` - DashboardInstanceAiGatewayRulesetsReorderBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayRulesetsReorderOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  reorder(
    instanceId: string,
    rulesetId: string,
    body: DashboardInstanceAiGatewayRulesetsReorderBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayRulesetsReorderOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/rulesets/${encodeURIComponent(rulesetId)}/reorder`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewayRulesetsReorderBody.transformTo(body),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceAiGatewayRulesetsReorderOutput
    );
  }
}
