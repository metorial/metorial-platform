import {
  BaseMetorialEndpoint,
  MetorialEndpointManager
} from '@metorial/util-endpoint';

import {
  mapDashboardInstanceConversationsMessagesFeedbackDeleteOutput,
  mapDashboardInstanceConversationsMessagesFeedbackSetBody,
  mapDashboardInstanceConversationsMessagesFeedbackSetOutput,
  type DashboardInstanceConversationsMessagesFeedbackDeleteOutput,
  type DashboardInstanceConversationsMessagesFeedbackSetBody,
  type DashboardInstanceConversationsMessagesFeedbackSetOutput
} from '../resources';

/**
 * @name Assistants controller
 * @description Assistant and conversation endpoints
 *
 * @see https://metorial.com/api
 * @see https://metorial.com/docs
 */
export class MetorialDashboardInstanceConversationsMessagesFeedbackEndpoint {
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
   * @name Set message feedback
   * @description Rate an assistant reply. Replaces any feedback you left before.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `assistantMessageId` - string
   * @param `body` - DashboardInstanceConversationsMessagesFeedbackSetBody
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsMessagesFeedbackSetOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  set(
    instanceId: string,
    assistantConversationId: string,
    assistantMessageId: string,
    body: DashboardInstanceConversationsMessagesFeedbackSetBody,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsMessagesFeedbackSetOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/messages/${assistantMessageId}/feedback`;

    let request = {
      path,
      body: mapDashboardInstanceConversationsMessagesFeedbackSetBody.transformTo(
        body
      ),

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._put(request).transform(
      mapDashboardInstanceConversationsMessagesFeedbackSetOutput
    );
  }

  /**
   * @name Delete message feedback
   * @description Remove the feedback you left on an assistant reply.
   *
   * @param `instanceId` - string
   * @param `assistantConversationId` - string
   * @param `assistantMessageId` - string
   * @param `opts` - { headers?: Record<string, string> }
   * @returns DashboardInstanceConversationsMessagesFeedbackDeleteOutput
   * @see https://metorial.com/api
   * @see https://metorial.com/docs
   */
  delete(
    instanceId: string,
    assistantConversationId: string,
    assistantMessageId: string,
    opts?: { headers?: Record<string, string> }
  ): Promise<DashboardInstanceConversationsMessagesFeedbackDeleteOutput> {
    let path = `dashboard/instances/${instanceId}/conversations/${assistantConversationId}/messages/${assistantMessageId}/feedback`;

    let request = {
      path,

      ...(opts?.headers ? { headers: opts.headers } : {})
    } as any;

    return this._delete(request).transform(
      mapDashboardInstanceConversationsMessagesFeedbackDeleteOutput
    );
  }
}
