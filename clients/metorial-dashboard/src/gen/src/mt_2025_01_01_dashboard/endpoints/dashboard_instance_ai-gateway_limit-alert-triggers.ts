import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceAiGatewayLimitAlertTriggersListOutput,
  mapDashboardInstanceAiGatewayLimitAlertTriggersListQuery,
  type DashboardInstanceAiGatewayLimitAlertTriggersListOutput,
  type DashboardInstanceAiGatewayLimitAlertTriggersListQuery
} from '../resources';

/**
 * @name AI Gateway Limit Alert Triggers controller
 * @description A limit alert trigger records one time a limit alert crossed a threshold, and whether its notification was delivered. Triggers are kept for 90 days.
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceAiGatewayLimitAlertTriggersEndpoint {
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
   * @name List AI gateway limit alert triggers
   * @description Returns a paginated list of limit alert triggers, newest first unless you change the order.
   *
   * @param `instanceId` - string
   * @param `query` - DashboardInstanceAiGatewayLimitAlertTriggersListQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayLimitAlertTriggersListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    instanceId: string,
    query?: DashboardInstanceAiGatewayLimitAlertTriggersListQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayLimitAlertTriggersListOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/limit-alert-triggers`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceAiGatewayLimitAlertTriggersListQuery.transformTo(
            query
          )
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewayLimitAlertTriggersListOutput
    );
  }
}
