import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceProjectsCreateBody,
  mapDashboardInstanceProjectsCreateOutput,
  mapDashboardInstanceProjectsDeleteOutput,
  mapDashboardInstanceProjectsGetOutput,
  mapDashboardInstanceProjectsListOutput,
  mapDashboardInstanceProjectsListQuery,
  mapDashboardInstanceProjectsUpdateBody,
  mapDashboardInstanceProjectsUpdateOutput,
  type DashboardInstanceProjectsCreateBody,
  type DashboardInstanceProjectsCreateOutput,
  type DashboardInstanceProjectsDeleteOutput,
  type DashboardInstanceProjectsGetOutput,
  type DashboardInstanceProjectsListOutput,
  type DashboardInstanceProjectsListQuery,
  type DashboardInstanceProjectsUpdateBody,
  type DashboardInstanceProjectsUpdateOutput
} from '../resources';

/**
 * @name Assistants controller
 * @description Assistant and conversation endpoints
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceProjectsEndpoint {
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
   * @name List assistant projects
   * @description List your assistant projects in an instance.
   *
   * @param `instanceId` - string
   * @param `query` - DashboardInstanceProjectsListQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceProjectsListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    instanceId: string,
    query?: DashboardInstanceProjectsListQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceProjectsListOutput> {
    let path = `dashboard/instances/${instanceId}/projects`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceProjectsListQuery.transformTo(query)
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(mapDashboardInstanceProjectsListOutput);
  }

  /**
   * @name Create assistant project
   * @description Create a project that groups assistant conversations with shared instructions, files, skills, a workspace and memories.
   *
   * @param `instanceId` - string
   * @param `body` - DashboardInstanceProjectsCreateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceProjectsCreateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  create(
    instanceId: string,
    body: DashboardInstanceProjectsCreateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceProjectsCreateOutput> {
    let path = `dashboard/instances/${instanceId}/projects`;

    let request = {
      path,
      body: mapDashboardInstanceProjectsCreateBody.transformTo(body),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceProjectsCreateOutput
    );
  }

  /**
   * @name Get assistant project
   * @description Get one of your assistant projects.
   *
   * @param `instanceId` - string
   * @param `assistantProjectId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceProjectsGetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  get(
    instanceId: string,
    assistantProjectId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceProjectsGetOutput> {
    let path = `dashboard/instances/${instanceId}/projects/${assistantProjectId}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(mapDashboardInstanceProjectsGetOutput);
  }

  /**
   * @name Update assistant project
   * @description Update the name, description or instructions of an assistant project. Send null to clear the description or instructions.
   *
   * @param `instanceId` - string
   * @param `assistantProjectId` - string
   * @param `body` - DashboardInstanceProjectsUpdateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceProjectsUpdateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  update(
    instanceId: string,
    assistantProjectId: string,
    body: DashboardInstanceProjectsUpdateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceProjectsUpdateOutput> {
    let path = `dashboard/instances/${instanceId}/projects/${assistantProjectId}`;

    let request = {
      path,
      body: mapDashboardInstanceProjectsUpdateBody.transformTo(body),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._patch(request).transform(
      mapDashboardInstanceProjectsUpdateOutput
    );
  }

  /**
   * @name Delete assistant project
   * @description Delete an assistant project together with its conversations, files, skills, workspace and memories. Deletion finishes in the background; the project is returned with the deleting status.
   *
   * @param `instanceId` - string
   * @param `assistantProjectId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceProjectsDeleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  delete(
    instanceId: string,
    assistantProjectId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceProjectsDeleteOutput> {
    let path = `dashboard/instances/${instanceId}/projects/${assistantProjectId}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._delete(request).transform(
      mapDashboardInstanceProjectsDeleteOutput
    );
  }
}
