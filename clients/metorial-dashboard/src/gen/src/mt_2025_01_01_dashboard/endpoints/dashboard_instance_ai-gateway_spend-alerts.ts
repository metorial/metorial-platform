import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceAiGatewaySpendAlertsCreateBody,
  mapDashboardInstanceAiGatewaySpendAlertsCreateOutput,
  mapDashboardInstanceAiGatewaySpendAlertsDeleteOutput,
  mapDashboardInstanceAiGatewaySpendAlertsGetOutput,
  mapDashboardInstanceAiGatewaySpendAlertsListOutput,
  mapDashboardInstanceAiGatewaySpendAlertsListQuery,
  mapDashboardInstanceAiGatewaySpendAlertsTestOutput,
  mapDashboardInstanceAiGatewaySpendAlertsUpdateBody,
  mapDashboardInstanceAiGatewaySpendAlertsUpdateOutput,
  type DashboardInstanceAiGatewaySpendAlertsCreateBody,
  type DashboardInstanceAiGatewaySpendAlertsCreateOutput,
  type DashboardInstanceAiGatewaySpendAlertsDeleteOutput,
  type DashboardInstanceAiGatewaySpendAlertsGetOutput,
  type DashboardInstanceAiGatewaySpendAlertsListOutput,
  type DashboardInstanceAiGatewaySpendAlertsListQuery,
  type DashboardInstanceAiGatewaySpendAlertsTestOutput,
  type DashboardInstanceAiGatewaySpendAlertsUpdateBody,
  type DashboardInstanceAiGatewaySpendAlertsUpdateOutput
} from '../resources';

/**
 * @name AI gateway spend alerts controller
 * @description Email and in-app notifications to organization members when spend crosses a share of a spend limit on the instance, a token or a consumer.
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceAiGatewaySpendAlertsEndpoint {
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
   * @name List AI gateway spend alerts
   * @description Returns a paginated list of spend alerts.
   *
   * @param `instanceId` - string
   * @param `query` - DashboardInstanceAiGatewaySpendAlertsListQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewaySpendAlertsListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    instanceId: string,
    query?: DashboardInstanceAiGatewaySpendAlertsListQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewaySpendAlertsListOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/spend-alerts`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceAiGatewaySpendAlertsListQuery.transformTo(query)
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewaySpendAlertsListOutput
    );
  }

  /**
   * @name Get AI gateway spend alert
   * @description Retrieves a spend alert by ID.
   *
   * @param `instanceId` - string
   * @param `spendAlertId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewaySpendAlertsGetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  get(
    instanceId: string,
    spendAlertId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewaySpendAlertsGetOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/spend-alerts/${encodeURIComponent(spendAlertId)}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewaySpendAlertsGetOutput
    );
  }

  /**
   * @name Create AI gateway spend alert
   * @description Creates a spend alert on a spend limit (metric spend_usd) of the instance, a token or a consumer.
   *
   * @param `instanceId` - string
   * @param `body` - DashboardInstanceAiGatewaySpendAlertsCreateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewaySpendAlertsCreateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  create(
    instanceId: string,
    body: DashboardInstanceAiGatewaySpendAlertsCreateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewaySpendAlertsCreateOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/spend-alerts`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewaySpendAlertsCreateBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceAiGatewaySpendAlertsCreateOutput
    );
  }

  /**
   * @name Update AI gateway spend alert
   * @description Updates the thresholds, recipients or enabled state of a spend alert. The scope and limit cannot be changed.
   *
   * @param `instanceId` - string
   * @param `spendAlertId` - string
   * @param `body` - DashboardInstanceAiGatewaySpendAlertsUpdateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewaySpendAlertsUpdateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  update(
    instanceId: string,
    spendAlertId: string,
    body: DashboardInstanceAiGatewaySpendAlertsUpdateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewaySpendAlertsUpdateOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/spend-alerts/${encodeURIComponent(spendAlertId)}`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewaySpendAlertsUpdateBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._patch(request).transform(
      mapDashboardInstanceAiGatewaySpendAlertsUpdateOutput
    );
  }

  /**
   * @name Delete AI gateway spend alert
   * @description Deletes a spend alert. Notifications already sent are kept.
   *
   * @param `instanceId` - string
   * @param `spendAlertId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewaySpendAlertsDeleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  delete(
    instanceId: string,
    spendAlertId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewaySpendAlertsDeleteOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/spend-alerts/${encodeURIComponent(spendAlertId)}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._delete(request).transform(
      mapDashboardInstanceAiGatewaySpendAlertsDeleteOutput
    );
  }

  /**
   * @name Test AI gateway spend alert
   * @description Sends the notification of a spend alert once, marked as a test, to the member making the request only.
   *
   * @param `instanceId` - string
   * @param `spendAlertId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewaySpendAlertsTestOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  test(
    instanceId: string,
    spendAlertId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewaySpendAlertsTestOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/spend-alerts/${encodeURIComponent(spendAlertId)}/test`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceAiGatewaySpendAlertsTestOutput
    );
  }
}
