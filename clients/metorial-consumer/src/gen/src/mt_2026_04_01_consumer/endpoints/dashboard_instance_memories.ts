import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceMemoriesDeleteOutput,
  mapDashboardInstanceMemoriesGetOutput,
  mapDashboardInstanceMemoriesListOutput,
  mapDashboardInstanceMemoriesListQuery,
  type DashboardInstanceMemoriesDeleteOutput,
  type DashboardInstanceMemoriesGetOutput,
  type DashboardInstanceMemoriesListOutput,
  type DashboardInstanceMemoriesListQuery
} from '../resources';

/**
 * @name Assistants controller
 * @description Assistant and conversation endpoints
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceMemoriesEndpoint {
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
   * @name List assistant memories
   * @description List the personal memory files the assistant keeps for you.
   *
   * @param `instanceId` - string
   * @param `query` - DashboardInstanceMemoriesListQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceMemoriesListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    instanceId: string,
    query?: DashboardInstanceMemoriesListQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceMemoriesListOutput> {
    let path = `dashboard/instances/${instanceId}/memories`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceMemoriesListQuery.transformTo(query)
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(mapDashboardInstanceMemoriesListOutput);
  }

  /**
   * @name Get assistant memory
   * @description Get a personal memory file the assistant keeps for you, including its content.
   *
   * @param `instanceId` - string
   * @param `assistantScopedFileId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceMemoriesGetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  get(
    instanceId: string,
    assistantScopedFileId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceMemoriesGetOutput> {
    let path = `dashboard/instances/${instanceId}/memories/${assistantScopedFileId}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(mapDashboardInstanceMemoriesGetOutput);
  }

  /**
   * @name Delete assistant memory
   * @description Delete a personal memory file the assistant keeps for you.
   *
   * @param `instanceId` - string
   * @param `assistantScopedFileId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceMemoriesDeleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  delete(
    instanceId: string,
    assistantScopedFileId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceMemoriesDeleteOutput> {
    let path = `dashboard/instances/${instanceId}/memories/${assistantScopedFileId}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._delete(request).transform(
      mapDashboardInstanceMemoriesDeleteOutput
    );
  }
}
