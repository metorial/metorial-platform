import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceProjectsFilesCreateBody,
  mapDashboardInstanceProjectsFilesCreateOutput,
  mapDashboardInstanceProjectsFilesDeleteOutput,
  mapDashboardInstanceProjectsFilesGetOutput,
  mapDashboardInstanceProjectsFilesListOutput,
  mapDashboardInstanceProjectsFilesListQuery,
  type DashboardInstanceProjectsFilesCreateBody,
  type DashboardInstanceProjectsFilesCreateOutput,
  type DashboardInstanceProjectsFilesDeleteOutput,
  type DashboardInstanceProjectsFilesGetOutput,
  type DashboardInstanceProjectsFilesListOutput,
  type DashboardInstanceProjectsFilesListQuery
} from '../resources';

/**
 * @name Assistants controller
 * @description Assistant and conversation endpoints
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceProjectsFilesEndpoint {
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
   * @name List assistant project files
   * @description List the files added to an assistant project.
   *
   * @param `instanceId` - string
   * @param `assistantProjectId` - string
   * @param `query` - DashboardInstanceProjectsFilesListQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceProjectsFilesListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    instanceId: string,
    assistantProjectId: string,
    query?: DashboardInstanceProjectsFilesListQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceProjectsFilesListOutput> {
    let path = `dashboard/instances/${instanceId}/projects/${assistantProjectId}/files`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceProjectsFilesListQuery.transformTo(query)
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceProjectsFilesListOutput
    );
  }

  /**
   * @name Create assistant project file
   * @description Add an uploaded file to an assistant project. Upload the file with the assistant_attachment purpose first. The assistant can read project files in every conversation of the project.
   *
   * @param `instanceId` - string
   * @param `assistantProjectId` - string
   * @param `body` - DashboardInstanceProjectsFilesCreateBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceProjectsFilesCreateOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  create(
    instanceId: string,
    assistantProjectId: string,
    body: DashboardInstanceProjectsFilesCreateBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceProjectsFilesCreateOutput> {
    let path = `dashboard/instances/${instanceId}/projects/${assistantProjectId}/files`;

    let request = {
      path,
      body: mapDashboardInstanceProjectsFilesCreateBody.transformTo(body),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceProjectsFilesCreateOutput
    );
  }

  /**
   * @name Get assistant project file
   * @description Get a file of an assistant project, including its content.
   *
   * @param `instanceId` - string
   * @param `assistantProjectId` - string
   * @param `assistantProjectFileId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceProjectsFilesGetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  get(
    instanceId: string,
    assistantProjectId: string,
    assistantProjectFileId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceProjectsFilesGetOutput> {
    let path = `dashboard/instances/${instanceId}/projects/${assistantProjectId}/files/${assistantProjectFileId}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceProjectsFilesGetOutput
    );
  }

  /**
   * @name Delete assistant project file
   * @description Remove a file from an assistant project.
   *
   * @param `instanceId` - string
   * @param `assistantProjectId` - string
   * @param `assistantProjectFileId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceProjectsFilesDeleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  delete(
    instanceId: string,
    assistantProjectId: string,
    assistantProjectFileId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceProjectsFilesDeleteOutput> {
    let path = `dashboard/instances/${instanceId}/projects/${assistantProjectId}/files/${assistantProjectFileId}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._delete(request).transform(
      mapDashboardInstanceProjectsFilesDeleteOutput
    );
  }
}
