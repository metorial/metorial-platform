import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceAiGatewayConsumerLimitsGetOutput,
  mapDashboardInstanceAiGatewayConsumerLimitsUpdateBody,
  mapDashboardInstanceAiGatewayConsumerLimitsUpdateOutput,
  type DashboardInstanceAiGatewayConsumerLimitsGetOutput,
  type DashboardInstanceAiGatewayConsumerLimitsUpdateBody,
  type DashboardInstanceAiGatewayConsumerLimitsUpdateOutput
} from '../resources';

/**
 * @name AI gateway consumer limits controller
 * @description Limits on one consumer across all of its tokens. Every token created for the consumer counts towards the same limits, in addition to its own.
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceAiGatewayConsumerLimitsEndpoint {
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
   * @name Get AI gateway consumer limits
   * @description Retrieves a consumer's limits with their usage in the current window.
   *
   * @param `instanceId` - string
   * @param `consumerId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayConsumerLimitsGetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  get(
    instanceId: string,
    consumerId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayConsumerLimitsGetOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/consumers/${encodeURIComponent(consumerId)}/limits`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewayConsumerLimitsGetOutput
    );
  }

  /**
   * @name Update AI gateway consumer limits
   * @description Replaces a consumer's limits. Removing a limit deletes the spend alerts on it.
   *
   * @param `instanceId` - string
   * @param `consumerId` - string
   * @param `body` - DashboardInstanceAiGatewayConsumerLimitsUpdateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayConsumerLimitsUpdateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  update(
    instanceId: string,
    consumerId: string,
    body: DashboardInstanceAiGatewayConsumerLimitsUpdateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayConsumerLimitsUpdateOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/consumers/${encodeURIComponent(consumerId)}/limits`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewayConsumerLimitsUpdateBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._put(request).transform(
      mapDashboardInstanceAiGatewayConsumerLimitsUpdateOutput
    );
  }
}
