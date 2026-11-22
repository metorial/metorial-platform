import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceConversationsWorkspaceListOutput,
  mapDashboardInstanceConversationsWorkspaceListQuery,
  type DashboardInstanceConversationsWorkspaceListOutput,
  type DashboardInstanceConversationsWorkspaceListQuery
} from '../resources';

/**
 * @name Assistants controller
 * @description Assistant and conversation endpoints
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceConversationsWorkspaceEndpoint {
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
   * @name List assistant conversation workspace files
   * @description List the files in the scratch workspace of an assistant conversation.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `query` - DashboardInstanceConversationsWorkspaceListQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsWorkspaceListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    instanceId: string,
    assistantConversationId: string,
    query?: DashboardInstanceConversationsWorkspaceListQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsWorkspaceListOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/workspace`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceConversationsWorkspaceListQuery.transformTo(query)
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceConversationsWorkspaceListOutput
    );
  }
}
