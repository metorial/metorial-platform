import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceAiGatewayModelAccessRulesCreateBody,
  mapDashboardInstanceAiGatewayModelAccessRulesCreateOutput,
  mapDashboardInstanceAiGatewayModelAccessRulesDeleteManyBody,
  mapDashboardInstanceAiGatewayModelAccessRulesDeleteManyOutput,
  mapDashboardInstanceAiGatewayModelAccessRulesDeleteOutput,
  mapDashboardInstanceAiGatewayModelAccessRulesGetOutput,
  mapDashboardInstanceAiGatewayModelAccessRulesListOutput,
  mapDashboardInstanceAiGatewayModelAccessRulesListQuery,
  mapDashboardInstanceAiGatewayModelAccessRulesUpdateBody,
  mapDashboardInstanceAiGatewayModelAccessRulesUpdateOutput,
  type DashboardInstanceAiGatewayModelAccessRulesCreateBody,
  type DashboardInstanceAiGatewayModelAccessRulesCreateOutput,
  type DashboardInstanceAiGatewayModelAccessRulesDeleteManyBody,
  type DashboardInstanceAiGatewayModelAccessRulesDeleteManyOutput,
  type DashboardInstanceAiGatewayModelAccessRulesDeleteOutput,
  type DashboardInstanceAiGatewayModelAccessRulesGetOutput,
  type DashboardInstanceAiGatewayModelAccessRulesListOutput,
  type DashboardInstanceAiGatewayModelAccessRulesListQuery,
  type DashboardInstanceAiGatewayModelAccessRulesUpdateBody,
  type DashboardInstanceAiGatewayModelAccessRulesUpdateOutput
} from '../resources';

/**
 * @name AI Gateway Model Access controller
 * @description Model access decides which models and providers the AI gateway lets requests use. Each ruleset has a policy with defaults for models and providers, and rules that allow or block a lab, model family, model, virtual model or provider. The most specific matching rule decides, and every ruleset that applies to a request has to allow it, unless a closer one overrides it.
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceAiGatewayModelAccessRulesEndpoint {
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
   * @name List AI gateway model access rules
   * @description Returns a paginated list of model access rules. Without `scope`, `token_id`, `consumer_id` or `ruleset_id`, the rules of every ruleset are returned.
   *
   * @param `instanceId` - string
   * @param `query` - DashboardInstanceAiGatewayModelAccessRulesListQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayModelAccessRulesListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    instanceId: string,
    query?: DashboardInstanceAiGatewayModelAccessRulesListQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayModelAccessRulesListOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/model-access/rules`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceAiGatewayModelAccessRulesListQuery.transformTo(
            query
          )
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewayModelAccessRulesListOutput
    );
  }

  /**
   * @name Get AI gateway model access rule
   * @description Retrieves a model access rule.
   *
   * @param `instanceId` - string
   * @param `ruleId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayModelAccessRulesGetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  get(
    instanceId: string,
    ruleId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayModelAccessRulesGetOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/model-access/rules/${encodeURIComponent(ruleId)}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewayModelAccessRulesGetOutput
    );
  }

  /**
   * @name Set AI gateway model access rules
   * @description Creates up to 500 rules for one owner at once. A target that already has a rule for the owner gets its effect and note replaced, so sending the same list twice changes nothing. Targets must exist in the model catalog.
   *
   * @param `instanceId` - string
   * @param `body` - DashboardInstanceAiGatewayModelAccessRulesCreateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayModelAccessRulesCreateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  create(
    instanceId: string,
    body: DashboardInstanceAiGatewayModelAccessRulesCreateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayModelAccessRulesCreateOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/model-access/rules`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewayModelAccessRulesCreateBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceAiGatewayModelAccessRulesCreateOutput
    );
  }

  /**
   * @name Update AI gateway model access rule
   * @description Updates a rule’s effect, enforcement or note. Omitted fields keep their current value. The owner and target cannot be changed.
   *
   * @param `instanceId` - string
   * @param `ruleId` - string
   * @param `body` - DashboardInstanceAiGatewayModelAccessRulesUpdateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayModelAccessRulesUpdateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  update(
    instanceId: string,
    ruleId: string,
    body: DashboardInstanceAiGatewayModelAccessRulesUpdateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayModelAccessRulesUpdateOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/model-access/rules/${encodeURIComponent(ruleId)}`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewayModelAccessRulesUpdateBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._patch(request).transform(
      mapDashboardInstanceAiGatewayModelAccessRulesUpdateOutput
    );
  }

  /**
   * @name Delete AI gateway model access rule
   * @description Permanently deletes a rule. Requests it matched fall back to a less specific rule or the owner’s default.
   *
   * @param `instanceId` - string
   * @param `ruleId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayModelAccessRulesDeleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  delete(
    instanceId: string,
    ruleId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayModelAccessRulesDeleteOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/model-access/rules/${encodeURIComponent(ruleId)}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._delete(request).transform(
      mapDashboardInstanceAiGatewayModelAccessRulesDeleteOutput
    );
  }

  /**
   * @name Delete AI gateway model access rules
   * @description Permanently deletes up to 500 rules at once. Fails without deleting anything when one of the IDs does not exist.
   *
   * @param `instanceId` - string
   * @param `body` - DashboardInstanceAiGatewayModelAccessRulesDeleteManyBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayModelAccessRulesDeleteManyOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  deleteMany(
    instanceId: string,
    body: DashboardInstanceAiGatewayModelAccessRulesDeleteManyBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayModelAccessRulesDeleteManyOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/model-access/rules/delete`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewayModelAccessRulesDeleteManyBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceAiGatewayModelAccessRulesDeleteManyOutput
    );
  }
}
