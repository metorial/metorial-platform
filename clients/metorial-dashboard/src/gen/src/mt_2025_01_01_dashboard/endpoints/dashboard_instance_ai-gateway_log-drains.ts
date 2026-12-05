import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceAiGatewayLogDrainsCreateBody,
  mapDashboardInstanceAiGatewayLogDrainsCreateOutput,
  mapDashboardInstanceAiGatewayLogDrainsDeleteOutput,
  mapDashboardInstanceAiGatewayLogDrainsGetOutput,
  mapDashboardInstanceAiGatewayLogDrainsListOutput,
  mapDashboardInstanceAiGatewayLogDrainsListQuery,
  mapDashboardInstanceAiGatewayLogDrainsRotateSecretOutput,
  mapDashboardInstanceAiGatewayLogDrainsUpdateBody,
  mapDashboardInstanceAiGatewayLogDrainsUpdateOutput,
  type DashboardInstanceAiGatewayLogDrainsCreateBody,
  type DashboardInstanceAiGatewayLogDrainsCreateOutput,
  type DashboardInstanceAiGatewayLogDrainsDeleteOutput,
  type DashboardInstanceAiGatewayLogDrainsGetOutput,
  type DashboardInstanceAiGatewayLogDrainsListOutput,
  type DashboardInstanceAiGatewayLogDrainsListQuery,
  type DashboardInstanceAiGatewayLogDrainsRotateSecretOutput,
  type DashboardInstanceAiGatewayLogDrainsUpdateBody,
  type DashboardInstanceAiGatewayLogDrainsUpdateOutput
} from '../resources';

/**
 * @name AI gateway log drains controller
 * @description Destinations the AI gateway streams inference logs to as requests complete: an HTTPS webhook, an OpenTelemetry collector, Datadog, Splunk or an S3 bucket. A drain receives requests made after it was created; use exports for earlier logs. An instance can have up to 5 drains.
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceAiGatewayLogDrainsEndpoint {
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
   * @name List AI gateway log drains
   * @description Returns a paginated list of log drains. Deleted drains are not included.
   *
   * @param `instanceId` - string
   * @param `query` - DashboardInstanceAiGatewayLogDrainsListQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayLogDrainsListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    instanceId: string,
    query?: DashboardInstanceAiGatewayLogDrainsListQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayLogDrainsListOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/log-drains`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceAiGatewayLogDrainsListQuery.transformTo(query)
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewayLogDrainsListOutput
    );
  }

  /**
   * @name Get AI gateway log drain
   * @description Retrieves a log drain by ID. Its secret is never returned.
   *
   * @param `instanceId` - string
   * @param `logDrainId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayLogDrainsGetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  get(
    instanceId: string,
    logDrainId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayLogDrainsGetOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/log-drains/${encodeURIComponent(logDrainId)}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewayLogDrainsGetOutput
    );
  }

  /**
   * @name Create AI gateway log drain
   * @description Creates a log drain. Webhook drains generate a signing secret, which is only returned in this response.
   *
   * @param `instanceId` - string
   * @param `body` - DashboardInstanceAiGatewayLogDrainsCreateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayLogDrainsCreateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  create(
    instanceId: string,
    body: DashboardInstanceAiGatewayLogDrainsCreateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayLogDrainsCreateOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/log-drains`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewayLogDrainsCreateBody.transformTo(body),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceAiGatewayLogDrainsCreateOutput
    );
  }

  /**
   * @name Update AI gateway log drain
   * @description Updates a log drain, pauses it or resumes it. Resuming also restarts a drain that was paused because delivery kept failing.
   *
   * @param `instanceId` - string
   * @param `logDrainId` - string
   * @param `body` - DashboardInstanceAiGatewayLogDrainsUpdateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayLogDrainsUpdateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  update(
    instanceId: string,
    logDrainId: string,
    body: DashboardInstanceAiGatewayLogDrainsUpdateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayLogDrainsUpdateOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/log-drains/${encodeURIComponent(logDrainId)}`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewayLogDrainsUpdateBody.transformTo(body),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._patch(request).transform(
      mapDashboardInstanceAiGatewayLogDrainsUpdateOutput
    );
  }

  /**
   * @name Rotate AI gateway log drain signing secret
   * @description Replaces the signing secret of a webhook drain. The new secret is only returned in this response, and the old one stops working immediately.
   *
   * @param `instanceId` - string
   * @param `logDrainId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayLogDrainsRotateSecretOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  rotateSecret(
    instanceId: string,
    logDrainId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayLogDrainsRotateSecretOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/log-drains/${encodeURIComponent(logDrainId)}/rotate-secret`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceAiGatewayLogDrainsRotateSecretOutput
    );
  }

  /**
   * @name Delete AI gateway log drain
   * @description Deletes a log drain. Delivery stops and its secret is discarded.
   *
   * @param `instanceId` - string
   * @param `logDrainId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayLogDrainsDeleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  delete(
    instanceId: string,
    logDrainId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayLogDrainsDeleteOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/log-drains/${encodeURIComponent(logDrainId)}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._delete(request).transform(
      mapDashboardInstanceAiGatewayLogDrainsDeleteOutput
    );
  }
}
