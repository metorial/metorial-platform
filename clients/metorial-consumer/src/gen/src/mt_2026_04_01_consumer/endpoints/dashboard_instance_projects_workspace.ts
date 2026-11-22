import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceProjectsWorkspaceListOutput,
  mapDashboardInstanceProjectsWorkspaceListQuery,
  type DashboardInstanceProjectsWorkspaceListOutput,
  type DashboardInstanceProjectsWorkspaceListQuery
} from '../resources';

/**
 * @name Assistants controller
 * @description Assistant and conversation endpoints
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceProjectsWorkspaceEndpoint {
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
   * @name List assistant project workspace files
   * @description List the files in the shared workspace of an assistant project.
   *
   * @param `instanceId` - string
   * @param `assistantProjectId` - string
   * @param `query` - DashboardInstanceProjectsWorkspaceListQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceProjectsWorkspaceListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    instanceId: string,
    assistantProjectId: string,
    query?: DashboardInstanceProjectsWorkspaceListQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceProjectsWorkspaceListOutput> {
    let path = `dashboard/instances/${instanceId}/projects/${assistantProjectId}/workspace`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceProjectsWorkspaceListQuery.transformTo(query)
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceProjectsWorkspaceListOutput
    );
  }
}
