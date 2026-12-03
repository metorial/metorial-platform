import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceAiGatewayRulesetAssignmentsAssignBody,
  mapDashboardInstanceAiGatewayRulesetAssignmentsAssignOutput,
  mapDashboardInstanceAiGatewayRulesetAssignmentsListOutput,
  mapDashboardInstanceAiGatewayRulesetAssignmentsListQuery,
  mapDashboardInstanceAiGatewayRulesetAssignmentsSetBody,
  mapDashboardInstanceAiGatewayRulesetAssignmentsSetOutput,
  mapDashboardInstanceAiGatewayRulesetAssignmentsUnassignBody,
  mapDashboardInstanceAiGatewayRulesetAssignmentsUnassignOutput,
  type DashboardInstanceAiGatewayRulesetAssignmentsAssignBody,
  type DashboardInstanceAiGatewayRulesetAssignmentsAssignOutput,
  type DashboardInstanceAiGatewayRulesetAssignmentsListOutput,
  type DashboardInstanceAiGatewayRulesetAssignmentsListQuery,
  type DashboardInstanceAiGatewayRulesetAssignmentsSetBody,
  type DashboardInstanceAiGatewayRulesetAssignmentsSetOutput,
  type DashboardInstanceAiGatewayRulesetAssignmentsUnassignBody,
  type DashboardInstanceAiGatewayRulesetAssignmentsUnassignOutput
} from '../resources';

/**
 * @name AI Gateway Ruleset Assignments controller
 * @description An assignment applies a shared ruleset to a consumer group, a consumer or a token. A subject can have several rulesets, and the order of their priority decides which one wins when they disagree.
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceAiGatewayRulesetAssignmentsEndpoint {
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
   * @name List AI gateway ruleset assignments
   * @description Returns the assignments of a ruleset, or of a consumer group, consumer or token. Pass `ruleset_id`, or `subject_kind` together with `subject_id`.
   *
   * @param `instanceId` - string
   * @param `query` - DashboardInstanceAiGatewayRulesetAssignmentsListQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayRulesetAssignmentsListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    instanceId: string,
    query?: DashboardInstanceAiGatewayRulesetAssignmentsListQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayRulesetAssignmentsListOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/ruleset-assignments`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceAiGatewayRulesetAssignmentsListQuery.transformTo(
            query
          )
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewayRulesetAssignmentsListOutput
    );
  }

  /**
   * @name Assign AI gateway ruleset
   * @description Assigns a ruleset to up to 100 consumer groups, consumers or tokens at once. Subjects that already have it keep their assignment. The everyone group cannot be assigned a ruleset, use the global rules instead.
   *
   * @param `instanceId` - string
   * @param `rulesetId` - string
   * @param `body` - DashboardInstanceAiGatewayRulesetAssignmentsAssignBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayRulesetAssignmentsAssignOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  assign(
    instanceId: string,
    rulesetId: string,
    body: DashboardInstanceAiGatewayRulesetAssignmentsAssignBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayRulesetAssignmentsAssignOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/rulesets/${encodeURIComponent(rulesetId)}/assignments`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewayRulesetAssignmentsAssignBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceAiGatewayRulesetAssignmentsAssignOutput
    );
  }

  /**
   * @name Unassign AI gateway ruleset
   * @description Removes a ruleset from up to 100 consumer groups, consumers or tokens at once. Subjects that do not have it are ignored.
   *
   * @param `instanceId` - string
   * @param `rulesetId` - string
   * @param `body` - DashboardInstanceAiGatewayRulesetAssignmentsUnassignBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayRulesetAssignmentsUnassignOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  unassign(
    instanceId: string,
    rulesetId: string,
    body: DashboardInstanceAiGatewayRulesetAssignmentsUnassignBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayRulesetAssignmentsUnassignOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/rulesets/${encodeURIComponent(rulesetId)}/assignments/delete`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewayRulesetAssignmentsUnassignBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceAiGatewayRulesetAssignmentsUnassignOutput
    );
  }

  /**
   * @name Set AI gateway rulesets of a subject
   * @description Replaces the rulesets assigned to one consumer group, consumer or token with the list you send. Rulesets missing from the list are unassigned.
   *
   * @param `instanceId` - string
   * @param `body` - DashboardInstanceAiGatewayRulesetAssignmentsSetBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayRulesetAssignmentsSetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  set(
    instanceId: string,
    body: DashboardInstanceAiGatewayRulesetAssignmentsSetBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayRulesetAssignmentsSetOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/ruleset-assignments`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewayRulesetAssignmentsSetBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._put(request).transform(
      mapDashboardInstanceAiGatewayRulesetAssignmentsSetOutput
    );
  }
}
