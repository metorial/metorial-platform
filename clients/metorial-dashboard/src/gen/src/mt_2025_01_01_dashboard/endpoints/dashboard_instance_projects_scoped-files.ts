import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceProjectsScopedFilesDeleteOutput,
  mapDashboardInstanceProjectsScopedFilesGetOutput,
  type DashboardInstanceProjectsScopedFilesDeleteOutput,
  type DashboardInstanceProjectsScopedFilesGetOutput
} from '../resources';

/**
 * @name Assistants controller
 * @description Assistant and conversation endpoints
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceProjectsScopedFilesEndpoint {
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
   * @name Get assistant project workspace or memory file
   * @description Get a workspace or memory file of an assistant project, including its content.
   *
   * @param `instanceId` - string
   * @param `assistantProjectId` - string
   * @param `assistantScopedFileId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceProjectsScopedFilesGetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  get(
    instanceId: string,
    assistantProjectId: string,
    assistantScopedFileId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceProjectsScopedFilesGetOutput> {
    let path = `dashboard/instances/${instanceId}/projects/${assistantProjectId}/scoped_files/${assistantScopedFileId}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceProjectsScopedFilesGetOutput
    );
  }

  /**
   * @name Delete assistant project workspace or memory file
   * @description Delete a workspace or memory file of an assistant project.
   *
   * @param `instanceId` - string
   * @param `assistantProjectId` - string
   * @param `assistantScopedFileId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceProjectsScopedFilesDeleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  delete(
    instanceId: string,
    assistantProjectId: string,
    assistantScopedFileId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceProjectsScopedFilesDeleteOutput> {
    let path = `dashboard/instances/${instanceId}/projects/${assistantProjectId}/scoped_files/${assistantScopedFileId}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._delete(request).transform(
      mapDashboardInstanceProjectsScopedFilesDeleteOutput
    );
  }
}
