import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceConversationsScopedFilesDeleteOutput,
  mapDashboardInstanceConversationsScopedFilesGetOutput,
  type DashboardInstanceConversationsScopedFilesDeleteOutput,
  type DashboardInstanceConversationsScopedFilesGetOutput
} from '../resources';

/**
 * @name Assistants controller
 * @description Assistant and conversation endpoints
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceConversationsScopedFilesEndpoint {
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
   * @name Get assistant conversation workspace file
   * @description Get a file of the scratch workspace of an assistant conversation, including its content.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `assistantScopedFileId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsScopedFilesGetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  get(
    instanceId: string,
    assistantConversationId: string,
    assistantScopedFileId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsScopedFilesGetOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/scoped_files/${assistantScopedFileId}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceConversationsScopedFilesGetOutput
    );
  }

  /**
   * @name Delete assistant conversation workspace file
   * @description Delete a file from the scratch workspace of an assistant conversation.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `assistantScopedFileId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsScopedFilesDeleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  delete(
    instanceId: string,
    assistantConversationId: string,
    assistantScopedFileId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsScopedFilesDeleteOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/scoped_files/${assistantScopedFileId}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._delete(request).transform(
      mapDashboardInstanceConversationsScopedFilesDeleteOutput
    );
  }
}
