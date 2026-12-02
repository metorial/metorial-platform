import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceAiGatewayAlertRecipientsCreateBody,
  mapDashboardInstanceAiGatewayAlertRecipientsCreateOutput,
  mapDashboardInstanceAiGatewayAlertRecipientsDeleteOutput,
  mapDashboardInstanceAiGatewayAlertRecipientsListOutput,
  mapDashboardInstanceAiGatewayAlertRecipientsListQuery,
  type DashboardInstanceAiGatewayAlertRecipientsCreateBody,
  type DashboardInstanceAiGatewayAlertRecipientsCreateOutput,
  type DashboardInstanceAiGatewayAlertRecipientsDeleteOutput,
  type DashboardInstanceAiGatewayAlertRecipientsListOutput,
  type DashboardInstanceAiGatewayAlertRecipientsListQuery
} from '../resources';

/**
 * @name AI Gateway Alert Recipients controller
 * @description An alert recipient subscribes an organization member to one limit alert, or to every alert of the instance. Members of any role can be recipients.
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceAiGatewayAlertRecipientsEndpoint {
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
   * @name List AI gateway alert recipients
   * @description Returns a paginated list of alert recipients. Without `all_alerts`, only recipients of a single alert are returned.
   *
   * @param `instanceId` - string
   * @param `query` - DashboardInstanceAiGatewayAlertRecipientsListQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayAlertRecipientsListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    instanceId: string,
    query?: DashboardInstanceAiGatewayAlertRecipientsListQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayAlertRecipientsListOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/alert-recipients`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceAiGatewayAlertRecipientsListQuery.transformTo(
            query
          )
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewayAlertRecipientsListOutput
    );
  }

  /**
   * @name Create AI gateway alert recipient
   * @description Subscribes a member to a limit alert, or to every alert of the instance when `limit_alert_id` is omitted. Fails with a conflict when the member is already subscribed.
   *
   * @param `instanceId` - string
   * @param `body` - DashboardInstanceAiGatewayAlertRecipientsCreateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayAlertRecipientsCreateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  create(
    instanceId: string,
    body: DashboardInstanceAiGatewayAlertRecipientsCreateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayAlertRecipientsCreateOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/alert-recipients`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewayAlertRecipientsCreateBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceAiGatewayAlertRecipientsCreateOutput
    );
  }

  /**
   * @name Delete AI gateway alert recipient
   * @description Permanently deletes an alert recipient, so the member stops receiving the alert. Members can delete their own recipients with read access.
   *
   * @param `instanceId` - string
   * @param `alertRecipientId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayAlertRecipientsDeleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  delete(
    instanceId: string,
    alertRecipientId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayAlertRecipientsDeleteOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/alert-recipients/${encodeURIComponent(alertRecipientId)}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._delete(request).transform(
      mapDashboardInstanceAiGatewayAlertRecipientsDeleteOutput
    );
  }
}
