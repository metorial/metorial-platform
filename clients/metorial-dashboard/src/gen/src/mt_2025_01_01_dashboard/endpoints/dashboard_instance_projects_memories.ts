import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceProjectsMemoriesListOutput,
  mapDashboardInstanceProjectsMemoriesListQuery,
  type DashboardInstanceProjectsMemoriesListOutput,
  type DashboardInstanceProjectsMemoriesListQuery
} from '../resources';

/**
 * @name Assistants controller
 * @description Assistant and conversation endpoints
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceProjectsMemoriesEndpoint {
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
   * @name List assistant project memories
   * @description List the memory files of an assistant project.
   *
   * @param `instanceId` - string
   * @param `assistantProjectId` - string
   * @param `query` - DashboardInstanceProjectsMemoriesListQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceProjectsMemoriesListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    instanceId: string,
    assistantProjectId: string,
    query?: DashboardInstanceProjectsMemoriesListQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceProjectsMemoriesListOutput> {
    let path = `dashboard/instances/${instanceId}/projects/${assistantProjectId}/memories`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceProjectsMemoriesListQuery.transformTo(query)
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceProjectsMemoriesListOutput
    );
  }
}
