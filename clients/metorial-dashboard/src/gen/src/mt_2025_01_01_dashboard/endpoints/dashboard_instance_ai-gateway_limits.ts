import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceAiGatewayLimitsCreateBody,
  mapDashboardInstanceAiGatewayLimitsCreateOutput,
  mapDashboardInstanceAiGatewayLimitsDeleteOutput,
  mapDashboardInstanceAiGatewayLimitsGetOutput,
  mapDashboardInstanceAiGatewayLimitsListOutput,
  mapDashboardInstanceAiGatewayLimitsListQuery,
  mapDashboardInstanceAiGatewayLimitsUpdateBody,
  mapDashboardInstanceAiGatewayLimitsUpdateOutput,
  type DashboardInstanceAiGatewayLimitsCreateBody,
  type DashboardInstanceAiGatewayLimitsCreateOutput,
  type DashboardInstanceAiGatewayLimitsDeleteOutput,
  type DashboardInstanceAiGatewayLimitsGetOutput,
  type DashboardInstanceAiGatewayLimitsListOutput,
  type DashboardInstanceAiGatewayLimitsListQuery,
  type DashboardInstanceAiGatewayLimitsUpdateBody,
  type DashboardInstanceAiGatewayLimitsUpdateOutput
} from '../resources';

/**
 * @name AI Gateway Limits controller
 * @description A limit caps what the AI gateway lets through per window, counting requests, tokens or spend. It applies to everyone in the instance, to one consumer, or to one token.
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceAiGatewayLimitsEndpoint {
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
   * @name List AI gateway limits
   * @description Returns a paginated list of limits with their current usage. Without `scope`, `token_id` or `consumer_id`, only limits that apply to everyone in the instance are returned.
   *
   * @param `instanceId` - string
   * @param `query` - DashboardInstanceAiGatewayLimitsListQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayLimitsListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    instanceId: string,
    query?: DashboardInstanceAiGatewayLimitsListQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayLimitsListOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/limits`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceAiGatewayLimitsListQuery.transformTo(query)
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewayLimitsListOutput
    );
  }

  /**
   * @name Get AI gateway limit
   * @description Retrieves a limit with its current usage.
   *
   * @param `instanceId` - string
   * @param `limitId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayLimitsGetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  get(
    instanceId: string,
    limitId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayLimitsGetOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/limits/${encodeURIComponent(limitId)}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewayLimitsGetOutput
    );
  }

  /**
   * @name Create AI gateway limit
   * @description Creates a limit. A limit counts independently of the others, and the lowest enforced limit for a metric and window applies.
   *
   * @param `instanceId` - string
   * @param `body` - DashboardInstanceAiGatewayLimitsCreateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayLimitsCreateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  create(
    instanceId: string,
    body: DashboardInstanceAiGatewayLimitsCreateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayLimitsCreateOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/limits`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewayLimitsCreateBody.transformTo(body),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceAiGatewayLimitsCreateOutput
    );
  }

  /**
   * @name Update AI gateway limit
   * @description Updates a limit. Omitted fields keep their current value. The scope, token, consumer and metric cannot be changed.
   *
   * @param `instanceId` - string
   * @param `limitId` - string
   * @param `body` - DashboardInstanceAiGatewayLimitsUpdateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayLimitsUpdateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  update(
    instanceId: string,
    limitId: string,
    body: DashboardInstanceAiGatewayLimitsUpdateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayLimitsUpdateOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/limits/${encodeURIComponent(limitId)}`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewayLimitsUpdateBody.transformTo(body),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._patch(request).transform(
      mapDashboardInstanceAiGatewayLimitsUpdateOutput
    );
  }

  /**
   * @name Delete AI gateway limit
   * @description Permanently deletes a limit and the alerts that watch it. Requests are no longer counted against it.
   *
   * @param `instanceId` - string
   * @param `limitId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayLimitsDeleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  delete(
    instanceId: string,
    limitId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayLimitsDeleteOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/limits/${encodeURIComponent(limitId)}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._delete(request).transform(
      mapDashboardInstanceAiGatewayLimitsDeleteOutput
    );
  }
}
