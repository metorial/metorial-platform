import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceAiGatewayLimitAlertsCreateBody,
  mapDashboardInstanceAiGatewayLimitAlertsCreateOutput,
  mapDashboardInstanceAiGatewayLimitAlertsDeleteOutput,
  mapDashboardInstanceAiGatewayLimitAlertsGetOutput,
  mapDashboardInstanceAiGatewayLimitAlertsListOutput,
  mapDashboardInstanceAiGatewayLimitAlertsListQuery,
  mapDashboardInstanceAiGatewayLimitAlertsTestOutput,
  mapDashboardInstanceAiGatewayLimitAlertsUpdateBody,
  mapDashboardInstanceAiGatewayLimitAlertsUpdateOutput,
  type DashboardInstanceAiGatewayLimitAlertsCreateBody,
  type DashboardInstanceAiGatewayLimitAlertsCreateOutput,
  type DashboardInstanceAiGatewayLimitAlertsDeleteOutput,
  type DashboardInstanceAiGatewayLimitAlertsGetOutput,
  type DashboardInstanceAiGatewayLimitAlertsListOutput,
  type DashboardInstanceAiGatewayLimitAlertsListQuery,
  type DashboardInstanceAiGatewayLimitAlertsTestOutput,
  type DashboardInstanceAiGatewayLimitAlertsUpdateBody,
  type DashboardInstanceAiGatewayLimitAlertsUpdateOutput
} from '../resources';

/**
 * @name AI Gateway Limit Alerts controller
 * @description A limit alert notifies organization members when usage crosses a share of a limit. It belongs to one limit, and members of any role can receive it.
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceAiGatewayLimitAlertsEndpoint {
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
   * @name List AI gateway limit alerts
   * @description Returns a paginated list of limit alerts. Without `scope`, `token_id`, `consumer_id` or `limit_id`, only alerts on limits that apply to everyone in the instance are returned.
   *
   * @param `instanceId` - string
   * @param `query` - DashboardInstanceAiGatewayLimitAlertsListQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayLimitAlertsListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    instanceId: string,
    query?: DashboardInstanceAiGatewayLimitAlertsListQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayLimitAlertsListOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/limit-alerts`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceAiGatewayLimitAlertsListQuery.transformTo(query)
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewayLimitAlertsListOutput
    );
  }

  /**
   * @name Get AI gateway limit alert
   * @description Retrieves a limit alert.
   *
   * @param `instanceId` - string
   * @param `limitAlertId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayLimitAlertsGetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  get(
    instanceId: string,
    limitAlertId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayLimitAlertsGetOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/limit-alerts/${encodeURIComponent(limitAlertId)}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewayLimitAlertsGetOutput
    );
  }

  /**
   * @name Create AI gateway limit alert
   * @description Creates a limit alert on a limit. The scope, token and consumer of the alert come from the limit.
   *
   * @param `instanceId` - string
   * @param `body` - DashboardInstanceAiGatewayLimitAlertsCreateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayLimitAlertsCreateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  create(
    instanceId: string,
    body: DashboardInstanceAiGatewayLimitAlertsCreateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayLimitAlertsCreateOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/limit-alerts`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewayLimitAlertsCreateBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceAiGatewayLimitAlertsCreateOutput
    );
  }

  /**
   * @name Update AI gateway limit alert
   * @description Updates a limit alert. Omitted fields keep their current value. The limit cannot be changed, and recipients are managed with the alert recipients endpoints.
   *
   * @param `instanceId` - string
   * @param `limitAlertId` - string
   * @param `body` - DashboardInstanceAiGatewayLimitAlertsUpdateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayLimitAlertsUpdateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  update(
    instanceId: string,
    limitAlertId: string,
    body: DashboardInstanceAiGatewayLimitAlertsUpdateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayLimitAlertsUpdateOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/limit-alerts/${encodeURIComponent(limitAlertId)}`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewayLimitAlertsUpdateBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._patch(request).transform(
      mapDashboardInstanceAiGatewayLimitAlertsUpdateOutput
    );
  }

  /**
   * @name Delete AI gateway limit alert
   * @description Permanently deletes a limit alert and its recipients. Notifications already sent are kept.
   *
   * @param `instanceId` - string
   * @param `limitAlertId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayLimitAlertsDeleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  delete(
    instanceId: string,
    limitAlertId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayLimitAlertsDeleteOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/limit-alerts/${encodeURIComponent(limitAlertId)}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._delete(request).transform(
      mapDashboardInstanceAiGatewayLimitAlertsDeleteOutput
    );
  }

  /**
   * @name Test AI gateway limit alert
   * @description Sends the notification of a limit alert once, marked as a test, to the member making the request only. Calling it again within a minute is rejected.
   *
   * @param `instanceId` - string
   * @param `limitAlertId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayLimitAlertsTestOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  test(
    instanceId: string,
    limitAlertId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayLimitAlertsTestOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/limit-alerts/${encodeURIComponent(limitAlertId)}/test`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceAiGatewayLimitAlertsTestOutput
    );
  }
}
