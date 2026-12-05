import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceAiGatewayExportsCreateBody,
  mapDashboardInstanceAiGatewayExportsCreateOutput,
  mapDashboardInstanceAiGatewayExportsGetOutput,
  mapDashboardInstanceAiGatewayExportsListOutput,
  mapDashboardInstanceAiGatewayExportsListQuery,
  type DashboardInstanceAiGatewayExportsCreateBody,
  type DashboardInstanceAiGatewayExportsCreateOutput,
  type DashboardInstanceAiGatewayExportsGetOutput,
  type DashboardInstanceAiGatewayExportsListOutput,
  type DashboardInstanceAiGatewayExportsListQuery
} from '../resources';

/**
 * @name AI gateway exports controller
 * @description An AI gateway export is a CSV or JSONL file of inference logs or usage for a fixed time range. The file is written in the background and deleted with the export after 7 days.
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceAiGatewayExportsEndpoint {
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
   * @name Create AI gateway export
   * @description Creates an export and starts writing its file. Poll the export until it is `completed`, then create a file link for its file to download it. Log exports need access to inference logs. At most 3 exports per instance can be in progress.
   *
   * @param `instanceId` - string
   * @param `body` - DashboardInstanceAiGatewayExportsCreateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayExportsCreateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  create(
    instanceId: string,
    body: DashboardInstanceAiGatewayExportsCreateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayExportsCreateOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/exports`;

    let request = {
      path,
      body: mapDashboardInstanceAiGatewayExportsCreateBody.transformTo(body),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceAiGatewayExportsCreateOutput
    );
  }

  /**
   * @name List AI gateway exports
   * @description Returns the exports that have not expired yet, newest first.
   *
   * @param `instanceId` - string
   * @param `query` - DashboardInstanceAiGatewayExportsListQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayExportsListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    instanceId: string,
    query?: DashboardInstanceAiGatewayExportsListQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayExportsListOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/exports`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceAiGatewayExportsListQuery.transformTo(query)
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewayExportsListOutput
    );
  }

  /**
   * @name Get AI gateway export
   * @description Retrieves an AI gateway export.
   *
   * @param `instanceId` - string
   * @param `exportId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceAiGatewayExportsGetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  get(
    instanceId: string,
    exportId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceAiGatewayExportsGetOutput> {
    let path = `dashboard/instances/${encodeURIComponent(instanceId)}/ai-gateway/exports/${encodeURIComponent(exportId)}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceAiGatewayExportsGetOutput
    );
  }
}
