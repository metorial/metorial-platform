import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceAiGatewayCachePurgeBody,
  mapDashboardInstanceAiGatewayCachePurgeOutput,
  type DashboardInstanceAiGatewayCachePurgeBody,
  type DashboardInstanceAiGatewayCachePurgeOutput
} from '../resources';

/**
 * @name AI Gateway Response Cache controller
 * @description The response cache holds model responses the AI gateway stored while response caching is enabled. Repeated identical requests are answered from it without calling the model.
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceAiGatewayCacheEndpoint {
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
   * @name Purge AI gateway response cache
   * @description Removes stored responses, so the next matching requests call the model again. Removes every stored response in the instance unless a token is given.
   *
   * @param `instanceId` - string
   * @param `body` - DashboardInstanceAiGatewayCachePurgeBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayCachePurgeOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  purge(
    instanceId: string,
    body: DashboardInstanceAiGatewayCachePurgeBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayCachePurgeOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/cache/purge`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewayCachePurgeBody.transformTo(body),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceAiGatewayCachePurgeOutput
    );
  }
}
