import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceAiGatewayPlaygroundSessionsCreateBody,
  mapDashboardInstanceAiGatewayPlaygroundSessionsCreateOutput,
  type DashboardInstanceAiGatewayPlaygroundSessionsCreateBody,
  type DashboardInstanceAiGatewayPlaygroundSessionsCreateOutput
} from '../resources';

/**
 * @name AI gateway playground controller
 * @description Short-lived sessions for sending requests to the AI gateway from the dashboard, optionally through an unsaved virtual model draft or with forced signal values.
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceAiGatewayPlaygroundSessionsEndpoint {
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
   * @name Create AI gateway playground session
   * @description Creates a token that is valid for 15 minutes and returns it with the inference URL to send requests to. Requests made with it go through limits, routing, billing and logging like any other and are logged with source `playground`. Create a new session to change the virtual model settings.
   *
   * @param `instanceId` - string
   * @param `body` - DashboardInstanceAiGatewayPlaygroundSessionsCreateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayPlaygroundSessionsCreateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  create(
    instanceId: string,
    body: DashboardInstanceAiGatewayPlaygroundSessionsCreateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayPlaygroundSessionsCreateOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/playground/sessions`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewayPlaygroundSessionsCreateBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceAiGatewayPlaygroundSessionsCreateOutput
    );
  }
}
