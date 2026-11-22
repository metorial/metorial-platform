import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceConversationsSkillsAttachBody,
  mapDashboardInstanceConversationsSkillsAttachOutput,
  mapDashboardInstanceConversationsSkillsDetachOutput,
  mapDashboardInstanceConversationsSkillsListOutput,
  mapDashboardInstanceConversationsSkillsListQuery,
  type DashboardInstanceConversationsSkillsAttachBody,
  type DashboardInstanceConversationsSkillsAttachOutput,
  type DashboardInstanceConversationsSkillsDetachOutput,
  type DashboardInstanceConversationsSkillsListOutput,
  type DashboardInstanceConversationsSkillsListQuery
} from '../resources';

/**
 * @name Assistants controller
 * @description Assistant and conversation endpoints
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceConversationsSkillsEndpoint {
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
   * @name List assistant conversation skills
   * @description List the skills attached to an assistant conversation.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `query` - DashboardInstanceConversationsSkillsListQuery
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsSkillsListOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  list(
    instanceId: string,
    assistantConversationId: string,
    query?: DashboardInstanceConversationsSkillsListQuery,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsSkillsListOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/skills`;

    let request = {
      path,

      query: query
        ? mapDashboardInstanceConversationsSkillsListQuery.transformTo(query)
        : undefined,
      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._get(request).transform(
      mapDashboardInstanceConversationsSkillsListOutput
    );
  }

  /**
   * @name Attach skill to assistant conversation
   * @description Attach a skill you can read to an assistant conversation. The assistant reads attached skills before it starts working.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `body` - DashboardInstanceConversationsSkillsAttachBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsSkillsAttachOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  attach(
    instanceId: string,
    assistantConversationId: string,
    body: DashboardInstanceConversationsSkillsAttachBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsSkillsAttachOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/skills`;

    let request = {
      path,
      body: mapDashboardInstanceConversationsSkillsAttachBody.transformTo(body),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._post(request).transform(
      mapDashboardInstanceConversationsSkillsAttachOutput
    );
  }

  /**
   * @name Detach skill from assistant conversation
   * @description Remove a skill from an assistant conversation.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `skillId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsSkillsDetachOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  detach(
    instanceId: string,
    assistantConversationId: string,
    skillId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsSkillsDetachOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/skills/${skillId}`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._delete(request).transform(
      mapDashboardInstanceConversationsSkillsDetachOutput
    );
  }
}
